// Appels aux modèles. Chaque appel renvoie la sortie validée par un schéma (zod),
// la réponse brute (pour l'annexe IA), les jetons consommés et le coût estimé.
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { modele } from "./config.mjs";

// Tarifs publics en USD par million de jetons (vérifiés le 11/12/2026).
// Cache : écriture à 1,25 fois le prix d'entrée, lecture au tarif « lecture_cache ».
const TARIFS = {
  "claude-opus-5-5": { entree: 4, sortie: 20, lecture_cache: 0.2 },
  "claude-sonnet-5-5": { entree: 2, sortie: 10, lecture_cache: 0.1 },
  "claude-haiku-5-5": { entree: 0.1, sortie: 0.5, lecture_cache: 0.01 }, // jusqu'à 100 000 jetons d'entrée
};
const cout = (nom, j) => {
  const t = TARIFS[nom];
  if (!t) return 0; // Gemini : offre gratuite de Google AI Studio (quotas), coût nul
  const usd = j.entree * t.entree + (j.ecriture_cache ?? 0) * t.entree * 1.25 + (j.lecture_cache ?? 0) * t.lecture_cache + j.sortie * t.sortie;
  return +(usd / 1e6).toFixed(4);
};

/** L'entrée peut être un texte, ou des morceaux { texte, cache } : le morceau marqué « cache »
 *  (ce qui ne change pas entre deux passages : brief, sources, grille) est mis en cache chez Anthropic. */
export const entreeEnTexte = (entree) => (Array.isArray(entree) ? entree.map((m) => m.texte).join("\n\n") : entree);

const attendre = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Appelle l'agent avec ses consignes (system) et ses entrées (données balisées).
 * @param {string} agent  briefeur | redacteur | prequalificateur
 * @param {string} systeme consignes versionnées
 * @param {string} entree  données de la tâche, entre balises
 * @param {z.ZodType} schema format de sortie imposé
 */
export async function appelerAgent(agent, systeme, entree, schema, { modeleForce } = {}) {
  if (process.env.LLM_SIMULATION === "1") return simuler(agent, schema);
  const m = modeleForce || modele(agent);
  const debut = Date.now();
  const res = m.fournisseur === "anthropic"
    ? await appelerClaude(m.nom, systeme, entree, schema, m.effort)
    : await appelerGemini(m.nom, systeme, entreeEnTexte(entree), schema);
  return {
    ...res,
    agent,
    fournisseur: m.fournisseur,
    modele: res.modele || m.nom,
    duree_s: +((Date.now() - debut) / 1000).toFixed(1),
    entree: entreeEnTexte(entree),
    cout_usd: cout(res.modele || m.nom, res.jetons),
  };
}

async function appelerClaude(nom, systeme, entree, schema, effort = "medium") {
  if (!process.env.ANTHROPIC_API_KEY && !process.env.ANTHROPIC_AUTH_TOKEN) {
    throw new Error("ANTHROPIC_API_KEY manquante (secret GitHub ou fichier .env local).");
  }
  const client = new Anthropic();
  // Repli côté serveur si un classifieur de sécurité refuse la requête
  // (proposé pour Sonnet / Opus / Fable ; Haiku n'en a pas).
  const repli = /^claude-(sonnet|opus|fable)-5/.test(nom) ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" } : {};
  // 20 000 jetons : le raisonnement du modèle en consomme une bonne part (jusqu'à 13 700 observés
  // pour un article). Au-delà de ~21 000, le SDK exige le mode streaming.
  const requete = {
    model: nom,
    max_tokens: 20000,
    ...repli,
    system: systeme,
    messages: [{
      role: "user",
      content: Array.isArray(entree)
        ? entree.map((m) => ({ type: "text", text: m.texte, ...(m.cache ? { cache_control: { type: "ephemeral" } } : {}) }))
        : entree,
    }],
    output_config: { effort, format: betaZodOutputFormat(schema) },
  };
  // Une réponse coupée (JSON incomplet) est rejouée une fois avant d'abandonner.
  let r;
  for (let essai = 1; ; essai++) {
    try {
      r = await client.beta.messages.parse(requete);
      if (r.stop_reason !== "max_tokens") break;
    } catch (e) {
      if (!/Failed to parse structured output/.test(e.message) || essai >= 2) throw e;
    }
    if (essai >= 2) break;
    console.warn(`  ${nom} : réponse tronquée, nouvel essai…`);
  }
  if (r.stop_reason === "refusal") {
    throw new Error(`Refus du modèle (${r.stop_details?.category ?? "sans catégorie"}).`);
  }
  if (r.stop_reason === "max_tokens") throw new Error("Réponse tronquée (max_tokens atteint).");
  const brut = r.content.filter((b) => b.type === "text").map((b) => b.text).join("");
  if (!r.parsed_output) throw new Error("Sortie non conforme au schéma.");
  return {
    donnees: r.parsed_output,
    brut,
    modele: r.model,
    jetons: {
      entree: r.usage.input_tokens,
      ecriture_cache: r.usage.cache_creation_input_tokens ?? 0,
      lecture_cache: r.usage.cache_read_input_tokens ?? 0,
      sortie: r.usage.output_tokens,
    },
  };
}

function schemaPourGemini(schema) {
  const js = z.toJSONSchema(schema);
  delete js.$schema;
  return js;
}

// Les alias de modèles Gemini changent souvent : on vérifie que le modèle demandé existe
// pour cette clé ; sinon on prend le Flash stable le plus récent (jamais Pro : sobriété et quotas).
let geminiResolu = null;
async function resoudreGemini(ai, demande) {
  if (geminiResolu) return geminiResolu;
  try {
    const dispo = [];
    for await (const m of await ai.models.list()) {
      if ((m.supportedActions ?? ["generateContent"]).includes("generateContent")) dispo.push(m.name.replace(/^models\//, ""));
    }
    if (dispo.includes(demande)) return (geminiResolu = demande);
    const version = (n) => parseFloat(n.match(/^gemini-(\d+(?:\.\d+)?)/)?.[1] ?? "0");
    const flash = dispo.filter((n) => /^gemini-\d+(\.\d+)?-flash$/.test(n)).sort((a, b) => version(b) - version(a));
    const repli = flash[0] ?? dispo.filter((n) => /flash/.test(n) && !/lite|image|tts|live|audio|embedding/.test(n)).sort((a, b) => version(b) - version(a))[0];
    if (!repli) throw new Error(`aucun modèle Flash parmi : ${dispo.join(", ")}`);
    console.warn(`  Modèle « ${demande} » indisponible pour cette clé : utilisation de « ${repli} ».`);
    return (geminiResolu = repli);
  } catch (e) {
    console.warn(`  Liste des modèles Gemini impossible (${e.message}) : essai direct de « ${demande} ».`);
    return (geminiResolu = demande);
  }
}

async function appelerGemini(nomDemande, systeme, entree, schema) {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error("GEMINI_API_KEY manquante (clé gratuite Google AI Studio, secret GitHub ou .env).");
  }
  // Délai maximal de 2 minutes par appel : un appel bloqué ne fige pas toute la chaîne.
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY, httpOptions: { timeout: 120000 } });
  const nom = await resoudreGemini(ai, nomDemande);
  let derniere;
  for (let essai = 1; essai <= 4; essai++) {
    try {
      const r = await ai.models.generateContent({
        model: nom,
        contents: entree,
        config: {
          systemInstruction: systeme,
          responseMimeType: "application/json",
          responseJsonSchema: schemaPourGemini(schema),
          temperature: 0.4,
        },
      });
      const brut = r.text ?? "";
      const donnees = schema.parse(JSON.parse(brut));
      return {
        donnees,
        brut,
        modele: r.modelVersion || nom,
        jetons: {
          entree: r.usageMetadata?.promptTokenCount ?? 0,
          sortie: (r.usageMetadata?.candidatesTokenCount ?? 0) + (r.usageMetadata?.thoughtsTokenCount ?? 0),
        },
      };
    } catch (e) {
      derniere = e;
      const statut = e?.status ?? e?.code;
      const reessayable = [429, 500, 503].includes(statut) || e instanceof SyntaxError || e instanceof z.ZodError;
      if (!reessayable || essai === 4) break;
      console.warn(`  Gemini, essai ${essai} échoué (${statut ?? e.name} ${String(e.message).slice(0, 120)}) : nouvel essai…`);
      await attendre(essai * 8000);
    }
  }
  throw derniere;
}

// Mode simulation (LLM_SIMULATION=1) : teste la plomberie de la chaîne sans appel payant,
// avec les données FICTIVES de agents/fixtures-tests.yml. Jamais utilisé pour publier.
async function simuler(agent, schema) {
  const { lireYaml } = await import("./config.mjs");
  const fx = lireYaml("agents/fixtures-tests.yml");
  const donnees = {
    briefeur: fx.brief_base,
    redacteur: fx.article_base,
    prequalificateur: {
      criteres: ["exactitude", "valeur", "citabilite", "conformite", "structure", "accessibilite", "technique"].map((id, i) => ({ id, note: [21, 11, 13, 14, 9, 8, 8][i], justification: "Simulation." })),
      faits: [{ fait: "30 % de la facture", source: "S1", statut: "vérifié" }],
      bloquants: [],
      injections: [],
      decision: "PUBLIER",
      corrections: ["Simulation 1", "Simulation 2", "Simulation 3"],
    },
    banc: { reponse: "Simulation [A].", documents_cites: ["A"] },
  }[agent];
  const valide = schema.parse(structuredClone(donnees));
  return { donnees: valide, brut: JSON.stringify(valide), agent, fournisseur: "simulation", modele: "simulation", jetons: { entree: 0, sortie: 0 }, duree_s: 0, cout_usd: 0 };
}
