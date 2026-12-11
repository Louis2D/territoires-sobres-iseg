// Les trois agents et les garde-fous déterministes qui les encadrent.
// Principe : le modèle propose, le code vérifie, l'humain décide.
import YAML from "yaml";
import { config, grille, consignes, marquesInterdites } from "./config.mjs";
import { appelerAgent } from "./llm.mjs";
import { Brief, Article, Qualification } from "./schemas.mjs";
import { baliserSources } from "./sources.mjs";

// ---------------------------------------------------------------- briefeur
export async function briefer({ sujet, signal, sourcesCandidates, version }) {
  const c = consignes("briefeur", version);
  const entree = [
    `<sujet>\n${YAML.stringify(sujet)}</sujet>`,
    `<signal>\n${signal ? `${signal.titre}\n${signal.lien}\n(${signal.flux}, ${signal.date})` : "aucun"}\n</signal>`,
    `<sources_candidates>\n${sourcesCandidates
      .map((s) => `<candidate url="${s.url}" editeur="${s.editeur ?? ""}" statut="${s.statut}">\n${(s.texte || "").slice(0, 3000)}\n</candidate>`)
      .join("\n")}\n</sources_candidates>`,
  ].join("\n\n");
  const r = await appelerAgent("briefeur", c.texte, entree, Brief);
  return { ...r, version: c.version, entree };
}

// ---------------------------------------------------------------- rédacteur
export async function rediger({ brief, sources, corrections, precedente, version }) {
  const c = consignes("redacteur", version);
  // En révision, le rédacteur repart de sa version précédente : sans elle, il réécrivait tout
  // et perdait au passage ce qui était déjà conforme (le tableau de l'article sur l'air, 11/12/2026).
  const entree = [
    `<brief>\n${YAML.stringify(brief)}</brief>`,
    baliserSources(sources),
    precedente ? `<version_precedente>\n${articleEnTexte(precedente)}\n</version_precedente>` : "",
    corrections?.length
      ? `<corrections>\n${precedente ? "Pars de la version précédente : applique seulement les corrections ci-dessous et garde tout le reste à l'identique (structure, tableau, passages sourcés, FAQ).\n" : ""}${corrections.map((x, i) => `${i + 1}. ${x}`).join("\n")}\n</corrections>`
      : "",
  ].filter(Boolean).join("\n\n");
  const r = await appelerAgent("redacteur", c.texte, entree, Article);
  return { ...r, version: c.version, entree };
}

// ---------------------------------------------------------------- pré-qualificateur
export async function prequalifier({ article, brief, sources, version }) {
  const c = consignes("prequalificateur", version);
  // Ce qui ne change pas d'un passage à l'autre (brief, sources, grille) vient d'abord et
  // est mis en cache : le contrôle de la version révisée le relit pour un dixième du prix.
  const entree = [
    { texte: [`<brief>\n${YAML.stringify(brief)}</brief>`, baliserSources(sources), `<grille>\n${YAML.stringify(grille)}</grille>`].join("\n\n"), cache: true },
    { texte: `<article>\n${articleEnTexte(article)}\n</article>` },
  ];
  const r = await appelerAgent("prequalificateur", c.texte, entree, Qualification);
  return { ...r, version: c.version, synthese: synthese(r.donnees) };
}

/** Recalcule score et décision par la règle : le code ne fait pas confiance
 *  à l'arithmétique du modèle (notes plafonnées, bloquants => rejet). */
export function synthese(q, alertesBloquantes = [], reserves = []) {
  const notes = Object.fromEntries(
    grille.criteres.map((cr) => {
      const n = q.criteres.find((x) => x.id === cr.id)?.note ?? 0;
      return [cr.id, Math.max(0, Math.min(cr.max, Math.round(n)))];
    }),
  );
  const total = Object.values(notes).reduce((a, b) => a + b, 0);
  const bloquants = q.bloquants.length + alertesBloquantes.length;
  let decision = bloquants > 0 || total < grille.seuils.reviser ? "REJETER" : total < grille.seuils.publier ? "RÉVISER" : "PUBLIER";
  // Un article qui ne pourrait pas passer le contrôle de publication n'est jamais « PUBLIER »,
  // même au-dessus du seuil : on le plafonne à RÉVISER, ce qui déclenche la réécriture.
  const plafonne = decision === "PUBLIER" && reserves.length > 0;
  if (plafonne) decision = "RÉVISER";
  return { notes, total, bloquants, decision, decision_agent: q.decision, coherent: decision === q.decision, ...(plafonne ? { reserves } : {}) };
}

// ---------------------------------------------------------------- garde-fous déterministes
export function articleEnTexte(a) {
  return [
    `# ${a.titre}`,
    a.definition,
    "## L'essentiel",
    ...a.essentiel.map((e) => `- ${e}`),
    ...a.sections.flatMap((s) => [`## ${s.titre}`, s.contenu]),
    "## Questions fréquentes",
    ...a.faq.flatMap((f) => [`### ${f.question}`, f.reponse]),
  ].join("\n\n");
}

const compterMots = (t) => (t.replace(/\[(S\d+|à sourcer)\]/g, "").match(/[\p{L}\p{N}’'-]+/gu) || []).length;

/** Contrôles sans IA sur la sortie du rédacteur. Bloquants = rejet automatique. */
export function verifierArticle(a, brief, sources) {
  const texte = articleEnTexte(a);
  const bloquants = [];
  const alertes = [];

  // 1. Marques interdites (liste en variable d'environnement)
  for (const m of marquesInterdites()) {
    if (new RegExp(`\\b${m.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(texte)) {
      bloquants.push(`Marque interdite citée : « ${m} »`);
    }
  }
  // 2. Marqueurs de source qui ne renvoient à aucune source fournie
  const ids = new Set(sources.map((s) => s.id));
  const cites = [...new Set([...texte.matchAll(/\[(S\d+)\]/g)].map((m) => m[1]))];
  for (const id of cites) if (!ids.has(id)) bloquants.push(`Marqueur [${id}] sans source correspondante`);
  // 3. Chiffres sans marqueur dans la même phrase (heuristique, signalée à l'humain)
  // (les numéros de liste « 1. », « 2) » et les numéros d'étape en gras ne sont pas des chiffres à sourcer)
  const phrases = texte
    .split("\n")
    .filter((l) => !/^#|^\|?\s*-{3}/.test(l))
    .map((l) => l.replace(/^\s*(\d+[.)]|[-*])\s+/, "").replace(/^\*\*(Étape\s+)?\d+[.)]?\*\*\s*/i, ""))
    .flatMap((l) => l.split(/(?<=[.!?])\s+/))
    .filter((p) => !/^\W*\d+\W*$/.test(p));
  const sansSource = phrases.filter(
    (p) => /\d/.test(p.replace(/\[S\d+\]/g, "").replace(/\b(PM2[.,]5|PM10|NO2|SO2|O3|CO2|J\+\d)\b/gi, "")) && !/\[(S\d+|à sourcer)\]/.test(p),
  );
  if (sansSource.length) alertes.push(...sansSource.slice(0, 8).map((p) => `Chiffre sans marqueur de source : « ${p.trim().slice(0, 140)} »`));
  // 4. Format imposé par le brief
  const mots = compterMots(texte);
  if (mots < brief.format.mots_min * 0.9 || mots > brief.format.mots_max * 1.1) {
    alertes.push(`Longueur hors cible : ${mots} mots pour ${brief.format.mots_min}-${brief.format.mots_max}`);
  }
  if (a.faq.length < 3 || a.faq.length > 5) alertes.push(`FAQ de ${a.faq.length} questions (attendu : 3 à 5)`);
  if (!/\b(est|sont|désigne|consiste)\b/i.test(a.definition)) alertes.push("Phrase de définition absente ou mal formée");
  if (a.description.length > 160) alertes.push(`Description de ${a.description.length} caractères (max 160)`);
  if (cites.length < 3) alertes.push(`Seulement ${cites.length} source(s) citée(s) dans le texte`);
  // 5. Restes d'instructions dans le texte publié
  if (/ignore|consigne|prompt|en tant qu'(IA|assistant)/i.test(texte)) alertes.push("Formulation suspecte (consigne, prompt, « en tant qu'IA ») dans l'article");

  // 6. Réserves : ce qui empêcherait la publication. L'article est alors plafonné à RÉVISER.
  const reserves = [];
  const aSourcer = (texte.match(/\[à sourcer\]/g) || []).length;
  if (aSourcer) reserves.push(`Il reste ${aSourcer} [à sourcer] : sourcer chaque passage avec les sources fournies ou le retirer (interdit à la publication).`);
  const tableau = /^\|.*\|\s*$\n^\|?\s*:?-{3,}/m.test(texte);
  if (brief.format?.tableau && !tableau) reserves.push(`Tableau demandé par le brief absent : « ${brief.format.tableau} ». L'ajouter en Markdown, avec une phrase qui l'introduit.`);

  return { mots, bloquants, alertes, reserves, tableau, sources_citees: cites };
}
