// Contrôles bloquants avant publication (vérification obligatoire sur chaque Pull Request).
// Aucun article ne part en production si un de ces contrôles échoue : c'est le verrou
// technique qui garantit que la validation humaine a bien eu lieu.
//
// Usage : node pipeline/controles.mjs            (contenus + configuration)
//         node pipeline/controles.mjs --site     (ajoute les contrôles du HTML généré, après build)
import fs from "node:fs";
import path from "node:path";
import YAML from "yaml";
import { config, grille, chemin, marquesInterdites } from "./lib/config.mjs";
import { domaineAutorise } from "./lib/sources.mjs";

const erreurs = [];
const avertissements = [];
const err = (ou, msg) => erreurs.push(`${ou} : ${msg}`);
const avert = (ou, msg) => avertissements.push(`${ou} : ${msg}`);
const aCompleter = (v) => !v || String(v).includes("[à compléter]");

// ------------------------------------------------------------ bac à sable
const vercel = JSON.parse(fs.readFileSync(chemin("vercel.json"), "utf8"));
const enTete = vercel.headers?.find((h) => h.source === "/(.*)")?.headers.find((x) => x.key.toLowerCase() === "x-robots-tag");
if (!/noindex/.test(enTete?.value ?? "")) err("vercel.json", "en-tête X-Robots-Tag noindex absent");
if (!/Disallow:\s*\/\s*$/m.test(fs.readFileSync(chemin("public", "robots.txt"), "utf8"))) err("robots.txt", "ne bloque pas tout le site");
const marques = marquesInterdites();
if (!marques.length) avert("environnement", "MARQUES_INTERDITES non définie : contrôle des marques désactivé");
config.equipe.forEach((p, i) => aCompleter(p.nom) && avert("config/ligne-editoriale.yml", `membre ${i + 1} de l'équipe à compléter`));

// ------------------------------------------------------------ articles
const dossier = chemin("content", "articles");
const fichiers = fs.readdirSync(dossier).filter((f) => f.endsWith(".md"));
const rechercheMarques = (texte, ou) => {
  for (const m of marques) if (new RegExp(`\\b${m.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(texte)) err(ou, `marque interdite « ${m} »`);
};

for (const f of fichiers) {
  const ou = `content/articles/${f}`;
  const brut = fs.readFileSync(path.join(dossier, f), "utf8");
  const m = brut.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!m) { err(ou, "frontmatter illisible"); continue; }
  const a = YAML.parse(m[1]);
  const corps = m[2];
  for (const champ of ["titre", "description", "slug", "sujet_id", "definition", "date_publication", "sources", "faq"]) {
    if (!a[champ]) err(ou, `champ obligatoire manquant : ${champ}`);
  }
  if (!a.sources || !a.faq) continue;
  if (`${a.slug}.md` !== f) err(ou, "le nom du fichier ne correspond pas au slug");
  if (a.description?.length > 160) avert(ou, `description de ${a.description.length} caractères`);
  if (a.faq.length < 3 || a.faq.length > 5) err(ou, `FAQ de ${a.faq.length} questions (3 à 5 attendues)`);
  if (a.sources.length < 3) err(ou, `${a.sources.length} source(s) : 3 minimum`);
  for (const s of a.sources) if (!domaineAutorise(s.url)) err(ou, `source hors liste blanche : ${s.url}`);
  const tout = [a.titre, a.description, a.definition, ...(a.essentiel ?? []), corps, ...a.faq.flatMap((q) => [q.question, q.reponse])].join("\n");
  rechercheMarques(tout, ou);
  const ids = new Set(a.sources.map((s) => s.id));
  for (const [, id] of tout.matchAll(/\[(S\d+)\]/g)) if (!ids.has(id)) err(ou, `marqueur [${id}] sans source`);
  if (/\[à sourcer\]/.test(tout)) err(ou, "il reste des [à sourcer] : sourcer ou retirer avant publication");
  if (/^#\s/m.test(corps)) err(ou, "titre H1 dans le corps (le H1 est le titre de l'article)");
  const mots = (tout.replace(/\[S\d+\]/g, "").match(/[\p{L}\p{N}’'-]+/gu) || []).length;
  const cible = config.carte_des_sujets.find((s) => s.id === a.sujet_id)?.mots;
  if (cible && (mots < cible[0] * 0.9 || mots > cible[1] * 1.15)) avert(ou, `${mots} mots pour une cible de ${cible[0]}-${cible[1]}`);

  // Validation humaine nommée (étapes 6 et 7 de la chaîne)
  if (aCompleter(a.relu_par)) err(ou, "relu_par à compléter (relecture humaine nommée)");
  if (aCompleter(a.valide_par)) err(ou, "valide_par à compléter (responsable éditorial nommé)");
  const ficheChemin = chemin("data", "revues-humaines", `${a.slug}.yml`);
  if (!fs.existsSync(ficheChemin)) { err(ou, "fiche de relecture humaine absente"); continue; }
  const r = YAML.parse(fs.readFileSync(ficheChemin, "utf8"));
  const oufiche = `data/revues-humaines/${a.slug}.yml`;
  if (aCompleter(r.relecteur)) err(oufiche, "relecteur à compléter");
  const notes = grille.criteres.map((c) => {
    const n = r.notes?.[c.id];
    if (typeof n !== "number") err(oufiche, `note « ${c.id} » manquante`);
    else if (n < 0 || n > c.max) err(oufiche, `note « ${c.id} » hors barème (${n}/${c.max})`);
    return typeof n === "number" ? n : 0;
  });
  const total = notes.reduce((x, y) => x + y, 0);
  if (r.bloquants?.length) err(oufiche, `bloquants signalés par l'humain : ${r.bloquants.join(" ; ")}`);
  if (r.decision !== "PUBLIER") err(oufiche, `décision humaine « ${r.decision ?? "vide"} » (PUBLIER requis)`);
  else if (total < grille.seuils.publier) err(oufiche, `décision PUBLIER incohérente avec la note ${total}/100`);
  if (!r.ecarts) avert(oufiche, "écarts agent / humain non commentés (livrable 4)");
}

// ------------------------------------------------------------ HTML généré (après build)
if (process.argv.includes("--site")) {
  const pages = [];
  const parcourir = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => (e.isDirectory() ? parcourir(path.join(d, e.name)) : e.name.endsWith(".html") && pages.push(path.join(d, e.name))));
  parcourir(chemin("dist"));
  for (const p of pages) {
    const ou = path.relative(chemin(), p);
    const html = fs.readFileSync(p, "utf8");
    if (!/<meta name="robots" content="noindex, nofollow">/.test(html)) err(ou, "balise meta robots noindex absente");
    if (!/class="bandeau" role="note"/.test(html)) err(ou, "bandeau « Projet pédagogique ISEG » absent");
    if (!/<html lang="fr">/.test(html)) err(ou, "langue de la page non déclarée");
    if ((html.match(/<h1[\s>]/g) || []).length !== 1) err(ou, "il faut exactement un titre H1");
    const niveaux = [...html.matchAll(/<h([1-6])[\s>]/g)].map((x) => +x[1]);
    niveaux.forEach((n, i) => i && n > niveaux[i - 1] + 1 && err(ou, `saut de niveau de titre (h${niveaux[i - 1]} puis h${n})`));
    if (/<img(?![^>]*\balt=)/.test(html)) err(ou, "image sans attribut alt");
    if (/<script(?![^>]*application\/ld\+json)/.test(html)) avert(ou, "script exécutable présent (le site doit fonctionner sans JavaScript)");
    for (const [, ld] of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
      try { JSON.parse(ld); } catch { err(ou, "JSON-LD invalide"); }
    }
    rechercheMarques(html.replace(/<[^>]+>/g, " "), ou);
  }
  console.log(`${pages.length} page(s) HTML contrôlée(s).`);
}

// ------------------------------------------------------------ bilan
const resume = [
  `### Contrôles de publication : ${erreurs.length ? "❌ bloqué" : "✅ conforme"}`,
  `${fichiers.length} article(s), ${erreurs.length} erreur(s), ${avertissements.length} avertissement(s).`,
  ...(erreurs.length ? ["", "**Erreurs (bloquantes)**", ...erreurs.map((e) => `- ${e}`)] : []),
  ...(avertissements.length ? ["", "**Avertissements**", ...avertissements.map((e) => `- ${e}`)] : []),
].join("\n");
console.log(resume);
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, resume + "\n");
process.exit(erreurs.length ? 1 : 0);
