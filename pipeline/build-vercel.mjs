// Build lancé par Vercel. Verrou de publication :
// - en production (branche main), le site n'est mis en ligne que si TOUS les contrôles passent
//   (relecture humaine faite, sources en liste blanche, aucune marque, noindex, bandeau…).
//   En cas d'échec, Vercel garde la version précédente en ligne : rien de non conforme n'est publié.
// - en aperçu (Pull Request d'un article), on construit quand même et on affiche les erreurs :
//   l'aperçu sert justement à la relecture humaine, qui n'est pas encore faite.
import { execFileSync } from "node:child_process";

const run = (...args) => execFileSync(process.execPath, args, { stdio: "inherit" });
run("site/build.mjs");
const production = process.env.VERCEL_ENV === "production";
try {
  run("pipeline/controles.mjs", "--site");
} catch {
  if (production) {
    console.error("\n⛔ Contrôles en échec : déploiement de production refusé, la version précédente reste en ligne.");
    process.exit(1);
  }
  console.warn("\n⚠ Aperçu construit malgré des contrôles en échec (normal avant la relecture humaine).");
}
