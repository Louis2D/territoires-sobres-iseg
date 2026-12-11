// ÉTAPES 1 à 3 de la chaîne : veille -> planification -> brief proposé.
// Lit les flux RSS, rattache chaque signal à un sujet de la carte, appelle l'agent
// briefeur et dépose le brief dans la file d'attente (Issue GitHub « brief:proposé »)
// en attente de validation humaine. Rien n'est rédigé ni publié à ce stade.
//
// Usage : node pipeline/veille.mjs [--max 2] [--sujet led] [--sans-ia]
import fs from "node:fs";
import YAML from "yaml";
import { XMLParser } from "fast-xml-parser";
import { config, chemin, aujourdhui } from "./lib/config.mjs";
import { recupererSource, domaineAutorise } from "./lib/sources.mjs";
import { briefer } from "./lib/agents.mjs";
import { journaliser, resumeAppel } from "./lib/journal.mjs";
import { surGitHub, creerIssue, listerIssues } from "./lib/github.mjs";

const args = process.argv.slice(2);
const opt = (n, d) => (args.includes(`--${n}`) ? args[args.indexOf(`--${n}`) + 1] ?? true : d);
const MAX = Number(opt("max", config.veille.max_briefs_par_execution));
const SUJET_FORCE = opt("sujet", null);
const SANS_IA = args.includes("--sans-ia");

const minuscule = (s) => s.toLocaleLowerCase("fr");
const texteDe = (v) => (typeof v === "object" && v !== null ? v["#text"] ?? "" : String(v ?? ""));

// ------------------------------------------------------------ 1. veille
async function lireFlux() {
  const parser = new XMLParser({ ignoreAttributes: false });
  const limite = Date.now() - config.veille.jours * 86400000;
  const signaux = [];
  for (const f of config.veille.flux) {
    try {
      const r = await fetch(f.url, { headers: { "User-Agent": "blog-pedagogique-iseg/1.0 (veille RSS, projet etudiant non commercial)" }, signal: AbortSignal.timeout(20000) });
      const x = parser.parse(await r.text());
      const items = [].concat(x?.rss?.channel?.item ?? x?.feed?.entry ?? []);
      let retenus = 0;
      for (const it of items) {
        const titre = texteDe(it.title).trim();
        const lien = typeof it.link === "object" ? it.link["@_href"] ?? texteDe(it.link) : String(it.link ?? "");
        const brute = it.pubDate || it["dc:date"] || it.updated || it.published ||
          texteDe(it.description).match(/datetime="([^"]+)"/)?.[1];
        let date = new Date(brute ?? Date.now());
        if (Number.isNaN(date.getTime())) date = new Date();
        if (!titre || date.getTime() < limite) continue;
        const resume = texteDe(it.description ?? it.summary).replace(/<[^>]+>/g, " ").slice(0, 400);
        const haystack = minuscule(`${titre} ${resume}`);
        if (!config.veille.mots_cles.some((k) => haystack.includes(minuscule(k)))) continue;
        signaux.push({ flux: f.nom, titre, lien, resume, date: date.toISOString().slice(0, 10) });
        retenus++;
      }
      console.log(`  ${f.nom} : ${items.length} éléments, ${retenus} pertinents`);
    } catch (e) {
      console.warn(`  ${f.nom} : flux illisible (${e.message})`);
    }
  }
  return signaux;
}

// ------------------------------------------------------------ 2. planification
function score(signal, sujet) {
  const h = minuscule(`${signal.titre} ${signal.resume}`);
  return sujet.mots_cles.reduce((n, k) => n + (h.includes(minuscule(k)) ? 1 : 0), 0);
}

async function sujetsDejaCouverts() {
  const couverts = new Set(
    fs.readdirSync(chemin("content", "articles")).filter((f) => f.endsWith(".md"))
      .map((f) => fs.readFileSync(chemin("content", "articles", f), "utf8").match(/^sujet_id:\s*(\S+)/m)?.[1])
      .filter(Boolean),
  );
  if (surGitHub()) {
    for (const i of await listerIssues("brief", "open")) {
      const m = i.labels.map((l) => l.name).find((n) => n.startsWith("sujet:"));
      if (m) couverts.add(m.slice(6));
    }
  }
  return couverts;
}

// ------------------------------------------------------------ 3. brief
function corpsIssue(brief, appel, signal, sources) {
  const b = brief;
  const lignesSources = b.sources
    .map((s) => {
      const st = sources.find((x) => x.url === s.url)?.statut ?? "non testée";
      return `| ${s.id} | [${s.editeur}](${s.url}) | ${s.pourquoi} | ${st} |`;
    })
    .join("\n");
  return `> Brief proposé automatiquement par l'**agent briefeur** (consignes ${appel.version}, modèle \`${appel.modele}\`) le ${aujourdhui()}.
> **Rien ne sera rédigé tant qu'un humain n'a pas ajouté le label \`brief:validé\`.**

### Question cible
${b.question_cible}

**Objectif** : ${b.objectif}
**Lecteur** : ${b.lecteur}
**Angle unique** : ${b.angle_unique}

### Sous-questions (fan-out)
${b.sous_questions.map((q) => `- ${q}`).join("\n")}

### Sources imposées
| Id | Source | Ce qu'elle établit | Récupération |
|---|---|---|---|
${lignesSources}

### Format
${b.format.mots_min} à ${b.format.mots_max} mots · définition de « ${b.format.concept_a_definir} » · FAQ de ${b.format.faq} questions · tableau : ${b.format.tableau}

### Interdits
${b.interdits.map((x) => `- ${x}`).join("\n")}

### Accessibilité
${b.accessibilite.map((x) => `- ${x}`).join("\n")}

### ⚠️ Points à vérifier avant validation
${b.points_a_verifier.length ? b.points_a_verifier.map((x) => `- [ ] ${x}`).join("\n") : "- [ ] Relire les sources"}
${b.hors_perimetre ? `\n> ⛔ **Hors périmètre selon l'agent** : ${b.motif_refus}\n` : ""}
${signal ? `\n**Signal de veille** : [${signal.titre}](${signal.lien}) (${signal.flux}, ${signal.date})\n` : ""}
---
### Pour valider (responsable éditorial)
1. Cocher les points à vérifier, corriger le bloc YAML ci-dessous si besoin : **c'est lui qui part au rédacteur**.
2. Pour une source qui bloque les robots (ex. Légifrance), ajouter un champ \`extrait:\` avec le passage utile copié à la main.
3. Ajouter le label **\`brief:validé\`** : la rédaction et la pré-qualification démarrent, puis une Pull Request est ouverte.

<details><summary>Brief machine (YAML modifiable)</summary>

\`\`\`yaml
${YAML.stringify(b)}\`\`\`
</details>`;
}

// ------------------------------------------------------------ exécution
console.log(`Veille du ${aujourdhui()} : lecture de ${config.veille.flux.length} flux…`);
const signaux = await lireFlux();
const couverts = await sujetsDejaCouverts();
const sujets = config.carte_des_sujets.filter((s) => (SUJET_FORCE ? s.id === SUJET_FORCE : !couverts.has(s.id)));
console.log(`${signaux.length} signaux pertinents ; sujets à traiter : ${sujets.map((s) => s.id).join(", ") || "aucun"}`);

const plan = sujets.slice(0, MAX).map((sujet) => {
  const meilleur = signaux.map((sg) => ({ sg, n: score(sg, sujet) })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n)[0];
  return { sujet, signal: meilleur?.sg ?? null };
});

const bilan = { etape: "veille", signaux: signaux.length, briefs: [] };
for (const { sujet, signal } of plan) {
  console.log(`\n→ Sujet « ${sujet.id} » : ${sujet.question}`);
  const candidates = config.sources_reference.filter((s) => s.sujets.includes(sujet.id));
  if (signal && domaineAutorise(signal.lien)) candidates.push({ url: signal.lien, editeur: signal.flux });
  const sources = await Promise.all(candidates.map(recupererSource));
  sources.forEach((s) => console.log(`  source ${s.statut.padEnd(28)} ${s.url}`));
  if (SANS_IA) continue;

  const sujetBrief = { id: sujet.id, type: sujet.type, question: sujet.question, longueur_mots: sujet.mots, requetes_du_panel: sujet.panel };
  const appel = await briefer({ sujet: sujetBrief, signal, sourcesCandidates: sources });
  const brief = { ...appel.donnees, sujet_id: sujet.id };
  journaliser({ etape: "brief", sujet: sujet.id, version_consignes: appel.version, ...resumeAppel(appel), hors_perimetre: brief.hors_perimetre });

  const titre = `Brief : ${brief.question_cible}`;
  const corps = corpsIssue(brief, appel, signal, sources);
  if (surGitHub()) {
    const issue = await creerIssue(titre, corps, ["brief", "brief:proposé", `sujet:${sujet.id}`]);
    console.log(`  ✓ Issue #${issue.number} créée : ${issue.html_url}`);
    bilan.briefs.push({ sujet: sujet.id, issue: issue.number });
  } else {
    fs.mkdirSync(chemin("data", "briefs"), { recursive: true });
    const f = chemin("data", "briefs", `${aujourdhui()}-${sujet.id}.md`);
    fs.writeFileSync(f, `# ${titre}\n\n${corps}\n`);
    console.log(`  ✓ Brief écrit en local : ${f}`);
    bilan.briefs.push({ sujet: sujet.id, fichier: f });
  }
}
journaliser(bilan);
console.log(`\nTerminé : ${bilan.briefs.length} brief(s) proposé(s).`);
