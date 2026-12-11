// ÉTAPES 4 à 6 de la chaîne : brief validé -> recherche -> rédaction -> pré-qualification.
// Déclenché quand un humain pose le label « brief:validé » sur une issue.
// Produit : l'article Markdown, le dossier de qualification (toutes les versions,
// prompts et réponses complètes pour l'annexe IA) et la fiche de relecture humaine
// à remplir. La publication reste une décision humaine (merge de la Pull Request).
//
// Usage : node pipeline/rediger.mjs --issue 12
//         node pipeline/rediger.mjs --brief data/briefs/mon-brief.yml   (en local)
import fs from "node:fs";
import YAML from "yaml";
import { config, grille, chemin, slugify, aujourdhui, masquerMarques } from "./lib/config.mjs";
import { recupererSource, sourceUtilisable } from "./lib/sources.mjs";
import { rediger, prequalifier, verifierArticle, synthese } from "./lib/agents.mjs";
import { journaliser, resumeAppel } from "./lib/journal.mjs";
import { surGitHub, lireIssue, extraireBrief } from "./lib/github.mjs";

const args = process.argv.slice(2);
const opt = (n) => (args.includes(`--${n}`) ? args[args.indexOf(`--${n}`) + 1] : null);
const MAX_REVISIONS = 1;

// ------------------------------------------------------------ brief
const numeroIssue = opt("issue");
let brief;
if (numeroIssue) {
  if (!surGitHub()) throw new Error("--issue nécessite GITHUB_TOKEN et GITHUB_REPOSITORY.");
  const issue = await lireIssue(numeroIssue);
  if (!issue.labels.some((l) => l.name === "brief:validé")) throw new Error(`L'issue #${numeroIssue} n'a pas le label brief:validé : arrêt.`);
  brief = extraireBrief(issue.body);
} else if (opt("brief")) {
  const t = fs.readFileSync(opt("brief"), "utf8");
  brief = t.includes("```yaml") ? extraireBrief(t) : YAML.parse(t);
} else {
  throw new Error("Préciser --issue N ou --brief chemin.yml");
}
if (brief.hors_perimetre) throw new Error(`Brief hors périmètre : ${brief.motif_refus}`);
const sujet = config.carte_des_sujets.find((s) => s.id === brief.sujet_id);
const slug = slugify(brief.question_cible);
console.log(`Rédaction de « ${brief.question_cible} » (${slug})`);

// ------------------------------------------------------------ recherche : sources en liste blanche
const sources = await Promise.all(brief.sources.map(recupererSource));
for (const s of sources) {
  console.log(`  ${s.id} ${s.statut}${s.injections?.length ? " ⚠ instructions suspectes" : ""} : ${s.url}`);
}
const utilisables = sources.filter(sourceUtilisable);
journaliser({ etape: "recherche", slug, sources: sources.map(({ id, url, statut, injections }) => ({ id, url, statut, injections: injections?.length ?? 0 })) });
if (utilisables.length < 3) {
  throw new Error(`Seulement ${utilisables.length} source(s) utilisable(s) sur ${sources.length} : il en faut 3. Compléter le brief (champ extrait: pour les sites qui bloquent).`);
}

// ------------------------------------------------------------ rédaction + pré-qualification, avec révision
const versions = [];
let corrections = [];
for (let tour = 0; tour <= MAX_REVISIONS; tour++) {
  const etiquette = tour === 0 ? "v1" : `v${tour + 1} (révision)`;
  console.log(`\n[${etiquette}] Rédaction…`);
  const red = await rediger({ brief, sources: utilisables, corrections, precedente: versions.at(-1)?.redaction.article });
  journaliser({ etape: "redaction", slug, tour, version_consignes: red.version, ...resumeAppel(red) });
  if (red.donnees.refus) {
    journaliser({ etape: "refus_redacteur", slug, motif: red.donnees.refus });
    throw new Error(`Le rédacteur refuse : ${red.donnees.refus}`);
  }
  const verif = verifierArticle(red.donnees, brief, utilisables);
  console.log(`  ${verif.mots} mots, ${verif.sources_citees.length} sources citées, ${verif.bloquants.length} bloquant(s) automatique(s), ${verif.alertes.length} alerte(s)`);

  console.log(`[${etiquette}] Pré-qualification indépendante…`);
  const pq = await prequalifier({ article: red.donnees, brief, sources: utilisables });
  const s = synthese(pq.donnees, verif.bloquants, verif.reserves);
  journaliser({ etape: "prequalification", slug, tour, version_consignes: pq.version, ...resumeAppel(pq), score: s.total, decision: s.decision, decision_agent: s.decision_agent });
  console.log(`  Score ${s.total}/100, décision ${s.decision}${s.coherent ? "" : ` (l'agent disait ${s.decision_agent})`}`);
  if (s.reserves) console.log(`  Plafonné à RÉVISER : ${s.reserves.join(" | ")}`);

  versions.push({
    tour,
    etiquette,
    date: new Date().toISOString(),
    corrections_recues: corrections,
    redaction: { consignes: red.version, modele: red.modele, jetons: red.jetons, cout_usd: red.cout_usd, entree: red.entree, reponse_brute: red.brut, article: red.donnees },
    controles_automatiques: verif,
    prequalification: { consignes: pq.version, modele: pq.modele, jetons: pq.jetons, cout_usd: pq.cout_usd, reponse_brute: pq.brut, grille: pq.donnees, synthese: s },
  });
  if (s.decision === "PUBLIER") break;
  const aGarder = brief.format?.tableau && verif.tableau ? ["Garde le tableau tel quel (il répond à la demande du brief) ; corrige seulement une cellule signalée."] : [];
  corrections = [...verif.bloquants, ...(verif.reserves ?? []), ...aGarder, ...pq.donnees.corrections, ...pq.donnees.bloquants.map((b) => `Bloquant ${b.type} : ${b.explication} (« ${b.extrait} »)`), ...verif.alertes.slice(0, 3)];
}

const finale = versions.at(-1);
const art = finale.redaction.article;
const synth = finale.prequalification.synthese;

// ------------------------------------------------------------ fichiers produits
// 1. L'article : le contenu éditorial en Markdown, les métadonnées en frontmatter
//    (le JSON-LD est généré au build à partir de ces métadonnées : jamais à la main).
const frontmatter = {
  titre: art.titre,
  description: art.description,
  slug,
  sujet_id: brief.sujet_id,
  type: sujet?.type ?? "satellite",
  question: brief.question_cible,
  definition: art.definition,
  essentiel: art.essentiel,
  date_publication: aujourdhui(),
  date_mise_a_jour: aujourdhui(),
  auteurs: config.equipe.map((p) => p.nom),
  relu_par: "[à compléter]",
  valide_par: "[à compléter]",
  sources: utilisables
    .filter((s) => finale.controles_automatiques.sources_citees.includes(s.id))
    .map((s) => ({ id: s.id, url: s.url, editeur: s.editeur, consultee_le: s.consultee_le })),
  faq: art.faq,
  a_sourcer: art.a_sourcer,
  ia: {
    redacteur: { modele: finale.redaction.modele, consignes: finale.redaction.consignes },
    prequalificateur: { modele: finale.prequalification.modele, consignes: finale.prequalification.consignes },
  },
  qualification: { score_agent: synth.total, decision_agent: synth.decision, versions: versions.length },
  brief_issue: numeroIssue ? Number(numeroIssue) : null,
};
const corps = art.sections.map((s) => `## ${s.titre}\n\n${s.contenu.trim()}\n`).join("\n");
fs.writeFileSync(chemin("content", "articles", `${slug}.md`), `---\n${YAML.stringify(frontmatter)}---\n\n${corps}`);

// 2. Le dossier complet de qualification (annexe IA : prompts, réponses complètes, versions).
fs.writeFileSync(chemin("data", "qualifications", `${slug}.json`), masquerMarques(JSON.stringify({ slug, brief, sources: sources.map(({ texte, ...s }) => s), versions }, null, 2)));

// 3. La fiche de relecture humaine, même grille, à remplir avant le merge.
const fiche = chemin("data", "revues-humaines", `${slug}.yml`);
if (!fs.existsSync(fiche)) {
  fs.writeFileSync(
    fiche,
    `# Relecture humaine de « ${art.titre} »
# Même grille que l'agent. Remplir les notes, la décision et l'analyse des écarts.
# La Pull Request ne peut pas être fusionnée tant que cette fiche n'est pas complète
# avec la décision PUBLIER (contrôle automatique « controles »).
article: ${slug}
relecteur: "[à compléter]"
date: null
notes:
${grille.criteres.map((c) => `  ${c.id}: null   # /${c.max} : ${c.question}`).join("\n")}
bloquants: []          # ex. ["Chiffre non sourcé : section 2, 40 %"]
decision: null         # PUBLIER | RÉVISER | REJETER
ecarts: ""             # Où l'agent et l'humain divergent, et qui avait raison ?
corrections_apportees: []   # Ce que l'équipe a modifié à la main (avant / après)
# Rappel agent : ${synth.total}/100, ${synth.decision}
`,
  );
}

// 4. Le résumé pour la Pull Request.
const lignes = grille.criteres.map((c) => {
  const g = finale.prequalification.grille.criteres.find((x) => x.id === c.id);
  return `| ${c.nom} | ${synth.notes[c.id]}/${c.max} | ${g?.justification ?? ""} |`;
});
const pr = `## ${art.titre}

> ${art.definition}

**Pré-qualification par l'agent** (${finale.prequalification.modele}, consignes ${finale.prequalification.consignes}) : **${synth.total}/100 → ${synth.decision}**
Rédaction : ${finale.redaction.modele}, consignes ${finale.redaction.consignes} · ${versions.length} version(s) · ${finale.controles_automatiques.mots} mots
${versions.length > 1 ? `\n🔁 **Article réécrit** : la v1 a obtenu ${versions[0].prequalification.synthese.total}/100 (${versions[0].prequalification.synthese.decision}), corrections renvoyées au rédacteur.\n` : ""}
| Critère | Note | Justification de l'agent |
|---|---|---|
${lignes.join("\n")}

${finale.prequalification.grille.bloquants.length || finale.controles_automatiques.bloquants.length ? `### ⛔ Bloquants\n${[...finale.controles_automatiques.bloquants, ...finale.prequalification.grille.bloquants.map((b) => `${b.type} : ${b.explication} (« ${b.extrait} »)`)].map((x) => `- ${x}`).join("\n")}\n` : ""}
### Corrections proposées
${finale.prequalification.grille.corrections.map((c) => `- ${c}`).join("\n")}

${finale.controles_automatiques.alertes.length ? `### Alertes des contrôles automatiques\n${finale.controles_automatiques.alertes.map((a) => `- ${a}`).join("\n")}\n` : ""}
${finale.prequalification.grille.injections.length ? `### 🛡️ Instructions suspectes repérées\n${finale.prequalification.grille.injections.map((a) => `- ${a}`).join("\n")}\n` : ""}
### Faits vérifiés par l'agent
| Fait | Source | Statut |
|---|---|---|
${finale.prequalification.grille.faits.map((f) => `| ${f.fait.replace(/\|/g, "/")} | ${f.source} | ${f.statut} |`).join("\n")}

---
### ✅ Avant de fusionner (humain)
- [ ] Lire l'article sur l'**aperçu Vercel** (lien posté par Vercel ci-dessous)
- [ ] Vérifier chaque fait dans sa source, corriger le Markdown si besoin
- [ ] Remplir \`data/revues-humaines/${slug}.yml\` (mêmes critères, décision, écarts)
- [ ] Renseigner \`relu_par\` et \`valide_par\` dans l'article
- [ ] Le contrôle **controles** est vert

${numeroIssue ? `Closes #${numeroIssue}` : ""}`;

const sortie = process.env.SORTIE_PR || chemin("data", "derniere-redaction.md");
fs.writeFileSync(sortie, masquerMarques(pr));
if (process.env.GITHUB_OUTPUT) {
  fs.appendFileSync(process.env.GITHUB_OUTPUT, `slug=${slug}\ndecision=${synth.decision}\nscore=${synth.total}\ntitre=${art.titre.replace(/\n/g, " ")}\n`);
}
console.log(`\n✓ content/articles/${slug}.md · score ${synth.total}/100 · ${synth.decision}`);
