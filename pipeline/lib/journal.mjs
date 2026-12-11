// Journal des actions : chaque exécution d'agent est tracée (preuve d'exécution,
// annexe IA, coût). Format JSON Lines, une ligne par événement, commité dans le dépôt.
import fs from "node:fs";
import { chemin, masquerMarques } from "./config.mjs";

const FICHIER = chemin("data", "journal.jsonl");

export function journaliser(evenement) {
  const ligne = {
    date: new Date().toISOString(),
    execution: process.env.GITHUB_RUN_ID ? `gh-${process.env.GITHUB_RUN_ID}` : "local",
    ...evenement,
  };
  fs.appendFileSync(FICHIER, masquerMarques(JSON.stringify(ligne)) + "\n");
  return ligne;
}

export function lireJournal() {
  if (!fs.existsSync(FICHIER)) return [];
  return fs
    .readFileSync(FICHIER, "utf8")
    .split("\n")
    .filter(Boolean)
    .map((l) => JSON.parse(l));
}

/** Résumé d'un appel d'agent pour le journal (sans le texte complet). */
export const resumeAppel = (r) => ({
  agent: r.agent,
  modele: r.modele,
  jetons_entree: r.jetons.entree,
  jetons_sortie: r.jetons.sortie,
  cout_usd: r.cout_usd,
  duree_s: r.duree_s,
});
