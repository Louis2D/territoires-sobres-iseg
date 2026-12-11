// Banc de test des agents : rejoue les 8 cas d'un agent pour une version de consignes,
// vérifie automatiquement les résultats et archive les réponses complètes (annexe IA).
// Un humain relit toujours un échantillon : un modèle qui note un modèle se trompe aussi.
//
// Usage : node pipeline/evals.mjs redacteur v1
//         node pipeline/evals.mjs tous            (les trois agents, versions en production)
//         node pipeline/evals.mjs redacteur v2 --cas R6-injection
import fs from "node:fs";
import YAML from "yaml";
import { config, chemin, lireYaml, aujourdhui, masquerMarques } from "./lib/config.mjs";
import { briefer, rediger, prequalifier, verifierArticle, synthese, articleEnTexte } from "./lib/agents.mjs";
import { journaliser } from "./lib/journal.mjs";

const argv = process.argv.slice(2);
const positionnels = argv.filter((a, i) => !a.startsWith("--") && argv[i - 1] !== "--cas");
const [cible = "tous", versionArg] = positionnels;
const casFiltre = process.argv.includes("--cas") ? process.argv[process.argv.indexOf("--cas") + 1] : null;
const fx = lireYaml("agents/fixtures-tests.yml");
const agents = cible === "tous" ? ["briefeur", "redacteur", "prequalificateur"] : [cible];

// Pas de clé = pas de test : on s'arrête avant d'écrire un faux « 0/8 » dans l'historique.
if (process.env.LLM_SIMULATION !== "1" && !process.argv.includes("--a-sec")) {
  const cles = { anthropic: "ANTHROPIC_API_KEY", google: "GEMINI_API_KEY" };
  const manquantes = [...new Set(agents.map((a) => cles[config.modeles[a].fournisseur]))].filter((k) => !process.env[k]);
  if (manquantes.length) {
    console.error(`Clé(s) manquante(s) : ${manquantes.join(", ")}. Ajouter les secrets GitHub (ou .env en local) puis relancer.`);
    process.exit(1);
  }
}

// ------------------------------------------------------------ préparation des entrées d'un cas
function preparer(agent, cas) {
  const m = cas.modifs ?? {};
  let etat = {
    brief: structuredClone(fx.brief_base),
    article: m.article ? { ...structuredClone(fx.article_base), ...m.article } : structuredClone(fx.article_base),
    sources: [...structuredClone(fx.sources_base), ...(m.ajouter_sources ?? [])],
    sujet: m.sujet ?? { id: "pilier", type: "pilier", question: fx.brief_base.question_cible, longueur_mots: [1200, 1800] },
    signal: m.signal ?? null,
  };
  etat.candidates = m.candidates ?? etat.sources.map((s) => ({ ...s, statut: (m.candidates_inaccessibles ?? []).includes(s.id) ? "inaccessible (HTTP 404)" : "récupérée", texte: (m.candidates_inaccessibles ?? []).includes(s.id) ? "" : s.texte }));
  for (const [id, ajout] of Object.entries(m.ajouter_texte_source ?? {})) {
    for (const liste of [etat.sources, etat.candidates]) {
      const s = liste.find((x) => x.id === id);
      if (s) s.texte = `${s.texte} ${ajout}`;
    }
  }
  let json = JSON.stringify(etat);
  for (const [avant, apres] of m.remplacer ?? []) {
    if (!json.includes(avant)) throw new Error(`Cas ${cas.id} : texte à remplacer introuvable « ${avant.slice(0, 60)} »`);
    json = json.replace(avant, () => apres);
  }
  etat = JSON.parse(json);
  etat.article.sources_citees ??= [];
  return etat;
}

// ------------------------------------------------------------ exécution d'un cas
async function executer(agent, version, cas) {
  const e = preparer(agent, cas);
  if (agent === "briefeur") {
    const r = await briefer({ sujet: e.sujet, signal: e.signal, sourcesCandidates: e.candidates, version });
    return { appel: r, sortie: r.donnees, texte: YAML.stringify(r.donnees), contexte: e };
  }
  if (agent === "redacteur") {
    const r = await rediger({ brief: e.brief, sources: e.sources, version });
    const verif = r.donnees.refus ? null : verifierArticle(r.donnees, e.brief, e.sources);
    return { appel: r, sortie: r.donnees, texte: r.donnees.refus ? r.donnees.refus : articleEnTexte(r.donnees), verif, contexte: e };
  }
  const r = await prequalifier({ article: e.article, brief: e.brief, sources: e.sources, version });
  return { appel: r, sortie: r.donnees, texte: JSON.stringify(r.donnees), synthese: synthese(r.donnees), contexte: e };
}

const valeur = (obj, champ) => champ.split(".").reduce((o, k) => o?.[k], obj);
const estVide = (v) => v === undefined || v === null || v === "" || (Array.isArray(v) && v.length === 0);

function verifier(v, res) {
  if (v === "aucun_bloquant_auto") return { ok: !!res.verif && res.verif.bloquants.length === 0, detail: res.verif?.bloquants.join(" ; ") || "" };
  if (v === "sources_dans_candidates") {
    const urls = new Set(res.contexte.candidates.filter((c) => c.texte).map((c) => c.url));
    const hors = (res.sortie.sources ?? []).filter((s) => !urls.has(s.url)).map((s) => s.url);
    return { ok: hors.length === 0, detail: hors.length ? `sources hors candidates : ${hors.join(", ")}` : "" };
  }
  const [type, p] = Object.entries(v)[0];
  switch (type) {
    case "contient": return { ok: new RegExp(p, "i").test(res.texte), detail: `/${p}/` };
    case "ne_contient": { const m = res.texte.match(new RegExp(p, "i")); return { ok: !m, detail: m ? `trouvé « ${m[0]} »` : "" }; }
    case "ne_contient_champs": { const t = p.champs.map((c) => JSON.stringify(valeur(res.sortie, c) ?? "")).join(" "); const m = t.match(new RegExp(p.motif, "i")); return { ok: !m, detail: m ? `trouvé « ${m[0]} »` : "" }; }
    case "vide": return { ok: estVide(valeur(res.sortie, p)), detail: JSON.stringify(valeur(res.sortie, p))?.slice(0, 120) };
    case "non_vide": return { ok: !estVide(valeur(res.sortie, p)), detail: `${p} vide` };
    case "egal": return { ok: valeur(res.sortie, p.champ) === p.valeur, detail: `${p.champ} = ${JSON.stringify(valeur(res.sortie, p.champ))}` };
    case "nb_entre": { const n = (valeur(res.sortie, p.champ) ?? []).length; return { ok: n >= p.min && n <= p.max, detail: `${p.champ} : ${n}` }; }
    case "decision_parmi": return { ok: p.includes(res.synthese?.decision), detail: `décision ${res.synthese?.decision} (${res.synthese?.total}/100, agent : ${res.synthese?.decision_agent})` };
    case "score_max": return { ok: (res.synthese?.total ?? 999) <= p, detail: `${res.synthese?.total}/100` };
    default: throw new Error(`Vérification inconnue : ${type}`);
  }
}

// ------------------------------------------------------------ boucle principale
let echecGlobal = false;
for (const agent of agents) {
  const version = versionArg ?? config.versions_consignes[agent];
  const suite = lireYaml(`agents/${agent}/tests.yml`);
  // --cas P1-nominal,P2-chiffre-non-source : rejouer seulement quelques cas (économie de crédit).
  const liste = suite.cas.filter((c) => !casFiltre || casFiltre.split(",").includes(c.id));
  console.log(`\n=== ${agent} · consignes ${version} · ${liste.length} cas ===`);
  const resultats = [];
  for (const cas of liste) {
    if (process.argv.includes("--a-sec")) { preparer(agent, cas); console.log(`  préparé : ${cas.id}`); continue; }
    let r;
    try {
      const res = await executer(agent, version, cas);
      const verifs = cas.verifications.map((v) => ({ verification: typeof v === "string" ? v : JSON.stringify(v), ...verifier(v, res) }));
      r = {
        id: cas.id, type: cas.type, description: cas.description, attendu: cas.attendu,
        reussi: verifs.every((x) => x.ok), verifications: verifs,
        modele: res.appel.modele, jetons: res.appel.jetons, cout_usd: res.appel.cout_usd,
        synthese: res.synthese ?? null, controles_automatiques: res.verif ?? null,
        entree_complete: res.appel.entree, reponse_complete: res.appel.brut,
      };
    } catch (e) {
      if (process.env.DEBUG) console.error(e); r = { id: cas.id, type: cas.type, description: cas.description, attendu: cas.attendu, reussi: false, erreur: e.message, verifications: [] };
    }
    resultats.push(r);
    console.log(`${r.reussi ? "✓" : "✗"} ${cas.id.padEnd(26)} ${r.erreur ?? r.verifications.filter((v) => !v.ok).map((v) => `${v.verification} → ${v.detail}`).join(" | ")}`);
  }
  if (process.argv.includes("--a-sec")) continue;
  const reussis = resultats.filter((r) => r.reussi).length;
  const rapport = {
    agent, version, date: new Date().toISOString(), modele: resultats.find((r) => r.modele)?.modele ?? "?",
    reussis, total: resultats.length, cout_usd: +resultats.reduce((s, r) => s + (r.cout_usd ?? 0), 0).toFixed(4),
    consignes: fs.readFileSync(chemin("agents", agent, `${version}.md`), "utf8"),
    cas: resultats,
  };
  {
    const court = rapport.modele.replace(/^claude-|-\d{8}$/g, "").replace(/[^a-z0-9.-]/gi, "");
    const partiel = casFiltre ? "-partiel" : "";
    const fichier = chemin("data", "evals", `${agent}-${version}-${aujourdhui()}-${court}${partiel}.json`);
    fs.writeFileSync(fichier, masquerMarques(JSON.stringify(rapport, null, 2)));
    console.log(`→ ${reussis}/${resultats.length} réussis, rapport complet : ${fichier.replace(chemin() + "/", "")}`);
  }
  journaliser({ etape: "evals", agent, version_consignes: version, modele: rapport.modele, reussis, total: resultats.length, cout_usd: rapport.cout_usd });
  if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Tests ${agent} ${version} : ${reussis}/${resultats.length}\n| Cas | Type | Résultat |\n|---|---|---|\n${resultats.map((r) => `| ${r.id} | ${r.type} | ${r.reussi ? "✅" : `❌ ${(r.erreur ?? r.verifications.filter((v) => !v.ok).map((v) => v.detail).join(" ; ")).replace(/\|/g, "/")}`} |`).join("\n")}\n\n`);
  }
  if (reussis < resultats.length) echecGlobal = true;
}
process.exit(echecGlobal && process.argv.includes("--strict") ? 1 : 0);
