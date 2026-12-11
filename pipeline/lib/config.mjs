// Chargement de la configuration, des consignes versionnées et de l'environnement.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import YAML from "yaml";

export const RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
export const chemin = (...p) => path.join(RACINE, ...p);

// Charge un fichier .env local (jamais commité) sans dépendance externe.
const envFile = chemin(".env");
if (fs.existsSync(envFile)) {
  for (const ligne of fs.readFileSync(envFile, "utf8").split("\n")) {
    const m = ligne.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

export const lireYaml = (rel) => YAML.parse(fs.readFileSync(chemin(rel), "utf8"));
export const config = lireYaml("config/ligne-editoriale.yml");
export const grille = lireYaml("agents/grille.yml");

/** Marques interdites : variable d'environnement, pour ne pas les publier dans le dépôt. */
export function marquesInterdites() {
  return (process.env.MARQUES_INTERDITES || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Masque les marques interdites dans tout ce qui devient public (issues, PR, fichiers commités).
 * Les agents reçoivent la liste en clair pour pouvoir l'appliquer, mais elle ne doit jamais
 * apparaître dans le dépôt public : un blog qui ne cite pas ces marques ne les affiche pas non plus.
 */
export function masquerMarques(texte) {
  let t = String(texte);
  for (const m of marquesInterdites()) {
    t = t.replace(new RegExp(`\\b${m.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "gi"), "[marque interdite]");
  }
  return t;
}

/** Consignes d'un agent, dans la version demandée (ou celle en production),
 *  avec les variables de la ligne éditoriale remplacées. */
export function consignes(agent, version = config.versions_consignes[agent]) {
  const fichier = chemin("agents", agent, `${version}.md`);
  if (!fs.existsSync(fichier)) throw new Error(`Consignes introuvables : agents/${agent}/${version}.md`);
  const marques = marquesInterdites();
  const vars = {
    BLOG: config.blog.nom,
    LECTEUR: `${config.lecteur.qui} ; ${config.lecteur.niveau} ; ${config.lecteur.contexte}`,
    PROMESSE: config.promesse.trim(),
    MARQUES: marques.length ? marques.join(", ") : "(liste fournie par l'environnement)",
    SEUIL_PUBLIER: grille.seuils.publier,
    SEUIL_PUBLIER_MOINS_1: grille.seuils.publier - 1,
    SEUIL_REVISER: grille.seuils.reviser,
  };
  const texte = fs.readFileSync(fichier, "utf8").replace(/\{\{([A-Z_0-9]+)\}\}/g, (m, k) => vars[k] ?? m);
  return { version, texte };
}

/** Modèle d'un agent : variable d'environnement si définie, sinon défaut de la config. */
export function modele(agent) {
  const m = config.modeles[agent];
  return { fournisseur: m.fournisseur, nom: process.env[m.modele_env] || m.defaut, effort: m.effort };
}

export const slugify = (s) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .replace(/^(.{0,60})(-.*)?$/, "$1")
    .replace(/-+$/, "");

export const aujourdhui = () => new Date().toISOString().slice(0, 10);
