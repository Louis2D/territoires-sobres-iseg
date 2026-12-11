// Accès minimal à l'API GitHub : la file d'attente des briefs, ce sont les Issues.
// Dans GitHub Actions, GITHUB_TOKEN et GITHUB_REPOSITORY sont fournis automatiquement
// (moindre privilège : permissions déclarées dans chaque workflow).
import YAML from "yaml";
import { masquerMarques } from "./config.mjs";

const API = "https://api.github.com";
export const surGitHub = () => Boolean(process.env.GITHUB_TOKEN && process.env.GITHUB_REPOSITORY);

async function gh(methode, route, corps) {
  const r = await fetch(`${API}/repos/${process.env.GITHUB_REPOSITORY}${route}`, {
    method: methode,
    headers: {
      Authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
    },
    body: corps ? masquerMarques(JSON.stringify(corps)) : undefined, // rien de public ne contient les marques
  });
  if (!r.ok) throw new Error(`GitHub ${methode} ${route} : HTTP ${r.status} ${await r.text()}`);
  return r.status === 204 ? null : r.json();
}

export const creerIssue = (titre, corps, labels) => gh("POST", "/issues", { title: titre, body: corps, labels });
export const lireIssue = (n) => gh("GET", `/issues/${n}`);
export const commenter = (n, corps) => gh("POST", `/issues/${n}/comments`, { body: corps });
export const ajouterLabels = (n, labels) => gh("POST", `/issues/${n}/labels`, { labels });
export const listerIssues = (label, etat = "all") =>
  gh("GET", `/issues?labels=${encodeURIComponent(label)}&state=${etat}&per_page=100`);

/** Le brief « machine » vit dans un bloc YAML de l'issue : l'humain peut le modifier avant validation. */
export function extraireBrief(corps) {
  const m = corps?.match(/```yaml\n([\s\S]*?)```/);
  if (!m) throw new Error("Aucun bloc ```yaml``` trouvé dans l'issue.");
  return YAML.parse(m[1]);
}
