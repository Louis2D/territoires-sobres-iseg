// Générateur du blog : Markdown + frontmatter -> HTML statique lisible sans JavaScript.
// Les données structurées (BlogPosting, FAQPage, DefinedTermSet…) sont générées ici,
// à partir des métadonnées validées : jamais écrites à la main ni par l'IA.
import fs from "node:fs";
import path from "node:path";
import YAML from "yaml";
import { marked } from "marked";
import { config, grille, chemin } from "../pipeline/lib/config.mjs";
import { lireJournal } from "../pipeline/lib/journal.mjs";

const DIST = chemin("dist");
const URL_SITE = config.blog.url.replace(/\/$/, "");
fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });

const esc = (s = "") => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const dateFr = (d) => (d ? new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }) : "");
const reelles = (noms) => noms.filter((n) => n && !n.includes("[à compléter]"));
const lireDossier = (rel, ext) => (fs.existsSync(chemin(rel)) ? fs.readdirSync(chemin(rel)).filter((f) => f.endsWith(ext)).sort() : []);

// ------------------------------------------------------------ données
const articles = lireDossier("content/articles", ".md").map((f) => {
  const brut = fs.readFileSync(chemin("content/articles", f), "utf8");
  const m = brut.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!m) throw new Error(`Frontmatter manquant : ${f}`);
  return { ...YAML.parse(m[1]), corps: m[2] };
});
const ordre = Object.fromEntries(config.carte_des_sujets.map((s, i) => [s.id, i]));
articles.sort((a, b) => (ordre[a.sujet_id] ?? 99) - (ordre[b.sujet_id] ?? 99));
const revues = Object.fromEntries(lireDossier("data/revues-humaines", ".yml").map((f) => [f.replace(/\.yml$/, ""), YAML.parse(fs.readFileSync(chemin("data/revues-humaines", f), "utf8"))]));
const qualifs = Object.fromEntries(lireDossier("data/qualifications", ".json").map((f) => [f.replace(/\.json$/, ""), JSON.parse(fs.readFileSync(chemin("data/qualifications", f), "utf8"))]));
const evals = lireDossier("data/evals", ".json").map((f) => JSON.parse(fs.readFileSync(chemin("data/evals", f), "utf8")));
const bancs = lireDossier("data/banc", ".json").map((f) => JSON.parse(fs.readFileSync(chemin("data/banc", f), "utf8")));
const journal = lireJournal();

const totalHumain = (r) => (r?.notes && Object.values(r.notes).every((n) => typeof n === "number") ? Object.values(r.notes).reduce((a, b) => a + b, 0) : null);

// ------------------------------------------------------------ gabarit commun
const NAV = [["/", "Articles"], ["/glossaire/", "Glossaire"], ["/coulisses/", "Coulisses"], ["/a-propos/", "À propos"]];
function page({ chemin: p, titre, description, contenu, jsonld = [] }) {
  const titreComplet = p === "/" ? `${config.blog.nom} : ${config.blog.sous_titre}` : `${titre} · ${config.blog.nom}`;
  const nav = NAV.map(([href, l]) => `<li><a href="${href}"${href === p ? ' aria-current="page"' : ""}>${l}</a></li>`).join("");
  const ld = jsonld.map((o) => `<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", ...o }).replace(/</g, "\\u003c")}</script>`).join("\n");
  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>${esc(titreComplet)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${URL_SITE}${p}">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/style.css">
${ld}
</head>
<body>
<a class="evitement" href="#contenu">Aller au contenu</a>
<div class="bandeau" role="note"><strong>Projet pédagogique ISEG</strong> : ${esc(config.blog.bandeau.replace(/^Projet pédagogique ISEG\s*:\s*/, ""))}</div>
<header class="site"><div class="interieur">
<a class="marque" href="/">${esc(config.blog.nom)}<span>${esc(config.blog.sous_titre)}</span></a>
<nav aria-label="Navigation principale"><ul>${nav}</ul></nav>
</div></header>
<main id="contenu" tabindex="-1">
${contenu}
</main>
<footer class="site"><div class="interieur">
<p>${esc(config.blog.nom)} est un exercice pédagogique (ISEG, cas pratique 2) : site non indexé, contenus rédigés avec l'aide de l'IA, vérifiés et validés par l'équipe. <a href="/a-propos/">Méthode et IA utilisées</a>.</p>
</div></footer>
</body>
</html>`;
}
function ecrire(p, html) {
  const dossier = path.join(DIST, p);
  fs.mkdirSync(dossier, { recursive: true });
  fs.writeFileSync(path.join(dossier, "index.html"), html);
}

// ------------------------------------------------------------ rendu Markdown
function rendreCorps(md, sources) {
  const parId = Object.fromEntries(sources.map((s, i) => [s.id, { ...s, n: i + 1 }]));
  let html = marked.parse(md, { gfm: true });
  html = html.replace(/\[(S\d+)\]/g, (m, id) => {
    const s = parId[id];
    return s ? `<sup class="src"><a href="#source-${id}" aria-label="Source ${s.n} : ${esc(s.editeur)}">[${s.n}]</a></sup>` : m;
  });
  html = html.replace(/\[à sourcer\]/g, '<mark class="a-sourcer">[à sourcer]</mark>');
  html = html.replace(/<table>/g, '<div class="tableau"><table>').replace(/<\/table>/g, "</table></div>");
  // Les H2 reçoivent un identifiant : passages autonomes adressables (citabilité).
  html = html.replace(/<h2>(.*?)<\/h2>/g, (m, t) => `<h2 id="${t.replace(/<[^>]+>/g, "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}">${t}</h2>`);
  return html;
}
const inline = (t) => marked.parseInline(t ?? "");

// ------------------------------------------------------------ articles
const auteurs = reelles(config.equipe.map((p) => p.nom));
const personnes = (noms) => reelles(noms).map((n) => ({ "@type": "Person", name: n }));
const blogLd = { "@type": "Blog", "@id": `${URL_SITE}/#blog`, name: config.blog.nom, description: config.blog.sous_titre, inLanguage: "fr-FR", url: `${URL_SITE}/` };

for (const a of articles) {
  const p = `/articles/${a.slug}/`;
  const autres = articles.filter((x) => x.slug !== a.slug);
  const revue = revues[a.slug];
  const scoreHumain = totalHumain(revue);
  const relu = reelles([a.relu_par])[0];
  const contenu = `<article class="prose">
<p class="surtitre">${a.type === "pilier" ? "Article pilier" : "Article satellite"} · ${esc(config.blog.nom)}</p>
<h1>${esc(a.titre)}</h1>
<p class="meta">Publié le <time datetime="${a.date_publication}">${dateFr(a.date_publication)}</time>${a.date_mise_a_jour && a.date_mise_a_jour !== a.date_publication ? ` · mis à jour le <time datetime="${a.date_mise_a_jour}">${dateFr(a.date_mise_a_jour)}</time>` : ""}${auteurs.length ? ` · par ${esc(auteurs.join(", "))}` : ""}</p>
<p class="definition">${rendreCorps(a.definition, a.sources).replace(/^<p>|<\/p>\n?$/g, "")}</p>
<section class="essentiel" aria-labelledby="essentiel"><h2 id="essentiel">L'essentiel</h2><ul>${a.essentiel.map((e) => `<li>${rendreCorps(e, a.sources).replace(/^<p>|<\/p>\n?$/g, "")}</li>`).join("")}</ul></section>
${rendreCorps(a.corps, a.sources)}
<section aria-labelledby="faq"><h2 id="faq">Questions fréquentes</h2>
${a.faq.map((f) => `<h3>${esc(f.question)}</h3>\n${rendreCorps(f.reponse, a.sources)}`).join("\n")}
</section>
<section aria-labelledby="sources"><h2 id="sources">Sources</h2>
<ol class="sources">${a.sources.map((s) => `<li id="source-${s.id}">${esc(s.editeur)}, <a href="${esc(s.url)}">${esc(s.url)}</a>, consultée le ${dateFr(s.consultee_le)}.</li>`).join("")}</ol>
</section>
<aside class="transparence" aria-label="Transparence sur l'usage de l'IA">
<p><strong>Comment cet article a été produit.</strong> Rédigé avec l'aide de l'IA (${esc(a.ia?.redacteur?.modele ?? "")}, consignes ${esc(a.ia?.redacteur?.consignes ?? "")}), pré-qualifié par un second modèle indépendant (${esc(a.ia?.prequalificateur?.modele ?? "")}) : ${a.qualification?.score_agent ?? "?"}/100${a.qualification?.versions > 1 ? `, après ${a.qualification.versions - 1} réécriture(s)` : ""}. ${relu ? `Relu, vérifié et validé par ${esc(relu)}${scoreHumain !== null ? ` (note humaine ${scoreHumain}/100)` : ""}.` : "<strong>Relecture humaine en attente.</strong>"} <a href="/coulisses/">Voir les coulisses</a>.</p>
</aside>
${autres.length ? `<nav aria-labelledby="serie"><h2 id="serie">Dans la même série</h2><ul>${autres.map((x) => `<li><a href="/articles/${x.slug}/">${esc(x.titre)}</a></li>`).join("")}</ul></nav>` : ""}
</article>`;
  const jsonld = [
    {
      "@type": "BlogPosting",
      "@id": `${URL_SITE}${p}#article`,
      headline: a.titre,
      description: a.description,
      abstract: a.definition.replace(/\s*\[S\d+\]/g, ""),
      inLanguage: "fr-FR",
      datePublished: a.date_publication,
      dateModified: a.date_mise_a_jour || a.date_publication,
      mainEntityOfPage: `${URL_SITE}${p}`,
      url: `${URL_SITE}${p}`,
      isPartOf: { "@id": `${URL_SITE}/#blog` },
      ...(personnes(a.auteurs ?? []).length ? { author: personnes(a.auteurs) } : {}),
      ...(relu ? { editor: { "@type": "Person", name: relu } } : {}),
      citation: a.sources.map((s) => ({ "@type": "CreativeWork", url: s.url, publisher: { "@type": "Organization", name: s.editeur } })),
      audience: { "@type": "Audience", audienceType: config.lecteur.qui },
    },
    {
      "@type": "FAQPage",
      mainEntity: a.faq.map((f) => ({ "@type": "Question", name: f.question, acceptedAnswer: { "@type": "Answer", text: f.reponse.replace(/\s*\[(S\d+|à sourcer)\]/g, "") } })),
    },
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: config.blog.nom, item: `${URL_SITE}/` },
        { "@type": "ListItem", position: 2, name: a.titre, item: `${URL_SITE}${p}` },
      ],
    },
  ];
  ecrire(p, page({ chemin: p, titre: a.titre, description: a.description, contenu, jsonld }));
}

// ------------------------------------------------------------ accueil
const pilier = articles.find((x) => x.type === "pilier");
const carte = config.carte_des_sujets.map((s) => {
  const a = articles.find((x) => x.sujet_id === s.id);
  return a
    ? `<li class="carte${s.type === "pilier" ? " pilier" : ""}"><span class="etiquette">${s.type === "pilier" ? "Article pilier" : "Satellite"}</span><h3><a href="/articles/${a.slug}/">${esc(a.titre)}</a></h3><p>${esc(a.description)}</p></li>`
    : `<li class="vide"><span class="etiquette">${s.type === "pilier" ? "Pilier" : "Satellite"} · en préparation</span><h3>${esc(s.question)}</h3><p>Brief en cours dans la chaîne de production.</p></li>`;
});
ecrire("/", page({
  chemin: "/",
  titre: config.blog.nom,
  description: config.promesse,
  contenu: `<section class="ouverture" aria-labelledby="titre-accueil">
<p class="surtitre">Carnet pédagogique · énergie, air, données</p>
<h1 id="titre-accueil">${esc(config.blog.nom)}</h1>
<p class="chapeau">${esc(config.promesse)}</p>
<p class="pour-qui">Pour qui : ${esc(config.lecteur.qui)}.</p>
${pilier ? `<a class="appel" href="/articles/${pilier.slug}/">Lire l'article pilier</a>` : `<a class="appel" href="/coulisses/">Voir la chaîne de production</a>`}
</section>
<p class="surtitre">La série</p>
<h2 class="titre-serie">Un article pilier et quatre satellites</h2>
<ul class="cartes">${carte.join("")}</ul>`,
  jsonld: [blogLd, { "@type": "WebSite", name: config.blog.nom, url: `${URL_SITE}/`, inLanguage: "fr-FR" }],
}));

// ------------------------------------------------------------ glossaire
ecrire("/glossaire/", page({
  chemin: "/glossaire/",
  titre: "Glossaire",
  description: "Dix termes de l'éclairage public, de l'énergie et de la qualité de l'air, définis en une phrase.",
  contenu: `<div class="prose"><p class="surtitre">Référence</p><h1>Glossaire</h1><p class="chapeau">Dix termes, une phrase chacun, repris à l'identique dans tous les articles.</p>
<dl>${config.glossaire.map((g) => `<dt id="${g.terme.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-")}"><strong>${esc(g.terme)}</strong></dt><dd>${esc(g.definition)}</dd>`).join("\n")}</dl></div>`,
  jsonld: [{ "@type": "DefinedTermSet", name: `Glossaire de ${config.blog.nom}`, hasDefinedTerm: config.glossaire.map((g) => ({ "@type": "DefinedTerm", name: g.terme, description: g.definition })) }],
}));

// ------------------------------------------------------------ à propos
const m = config.modeles;
ecrire("/a-propos/", page({
  chemin: "/a-propos/",
  titre: "À propos : méthode, IA utilisées, équipe",
  description: "Méthode de production, intelligences artificielles utilisées et équipe du blog pédagogique.",
  contenu: `<div class="prose"><p class="surtitre">Méthode · IA · équipe</p><h1>À propos</h1>
<p class="chapeau">${esc(config.blog.nom)} est le blog « bac à sable » d'une équipe d'étudiants de l'ISEG (MBA spécialisé, 4e année), réalisé pour le cas pratique « Être visible dans les IA ». Il n'est pas indexé et ne représente aucune entreprise.</p>
<h2>Notre promesse</h2><p>${esc(config.promesse)} Lecteur visé : ${esc(config.lecteur.qui)}.</p>
<h2>Les IA utilisées, et pour quoi</h2>
<div class="tableau"><table><caption>Agents de la chaîne de production</caption>
<thead><tr><th scope="col">Agent</th><th scope="col">Rôle</th><th scope="col">Modèle</th></tr></thead><tbody>
<tr><td>Briefeur</td><td>Transforme une question et des sources en brief</td><td>${esc(m.briefeur.defaut)} (${m.briefeur.fournisseur === "google" ? "Google" : "Anthropic"})</td></tr>
<tr><td>Rédacteur</td><td>Rédige à partir du brief validé et des seules sources fournies</td><td>${esc(m.redacteur.defaut)} (${m.redacteur.fournisseur === "google" ? "Google" : "Anthropic"})</td></tr>
<tr><td>Pré-qualificateur</td><td>Note l'article sur 100, vérifie chaque fait, peut bloquer la publication</td><td>${esc(m.prequalificateur.defaut)} (Anthropic)</td></tr>
</tbody></table></div>
<p>Le rédacteur et le contrôleur sont deux modèles différents, et le contrôleur est le plus capable des deux : celui qui rédige n'est pas celui qui contrôle. Le banc de citabilité interroge deux IA de deux fournisseurs (${esc(m.banc_gemini.defaut)} et ${esc(m.banc_claude.defaut)}).</p>
<h2>Notre méthode</h2>
<ol>
<li>Chaque article répond à une vraie question posée aux IA, issue de notre panel de requêtes du cas 1.</li>
<li>Un brief en huit rubriques est proposé par l'IA puis <strong>validé par un humain</strong>.</li>
<li>Chaque fait est relié à une source publique d'une liste blanche (ministère, Cerema, Atmo France…). Une information sans source est retirée.</li>
<li>Chaque article est noté deux fois avec la même grille sur 100 : par l'agent et par un membre de l'équipe. Un bloquant (fait faux, chiffre non sourcé, marque citée) empêche la publication.</li>
<li>La publication est une décision humaine nommée. Tous les prompts, réponses et notes sont consultables dans les <a href="/coulisses/">coulisses</a>.</li>
</ol>
<h2>Transparence (AI Act, article 50)</h2>
<p>Les textes sont rédigés avec l'aide de l'IA, relus, vérifiés et validés par l'équipe, qui en porte la responsabilité éditoriale. La mention figure aussi au bas de chaque article.</p>
<h2>Bac à sable</h2>
<p>Ce site ne doit polluer ni les moteurs ni les IA : en-tête <code>X-Robots-Tag: noindex, nofollow</code>, balise <code>meta robots</code> sur chaque page et <code>robots.txt</code> qui interdit l'exploration. Il sera mis hors ligne après l'évaluation si l'enseignant le demande.</p>
<h2>L'équipe</h2>
<ul>${config.equipe.map((p) => `<li><strong>${esc(p.nom)}</strong> : ${esc(p.role)}</li>`).join("")}</ul>
</div>`,
}));

// ------------------------------------------------------------ coulisses
const ETAPES = [
  ["Veille", "Flux RSS (Cerema, actualités) lus chaque lundi", "GitHub Actions"],
  ["Planification", "Rattachement à la carte des sujets (fan-out du cas 1)", "Script"],
  ["Brief", "Proposé par l'agent briefeur, validé par le responsable éditorial", "Claude Haiku + humain", true],
  ["Recherche", "Téléchargement des sources en liste blanche, détection d'injections", "Script"],
  ["Rédaction", "Agent rédacteur, sources balisées comme données", "Claude Haiku"],
  ["Pré-qualification", "Agent indépendant + contrôles automatiques + note humaine", "Claude Sonnet + humain", true],
  ["Validation", "Relecture sur l'aperçu Vercel, fusion de la Pull Request", "Humain nommé", true],
  ["Publication", "Déploiement automatique, noindex vérifié", "Vercel"],
  ["Diffusion", "Déclinaisons (hors bac à sable)", "Équipe"],
  ["Mesure", "Banc d'essai de citabilité, deux IA, cinq essais", "Script + 2 IA"],
];
const lignesArticles = articles.map((a) => {
  const q = qualifs[a.slug];
  const v1 = q?.versions?.[0]?.prequalification?.synthese;
  const fin = q?.versions?.at(-1)?.prequalification?.synthese;
  const r = revues[a.slug];
  const h = totalHumain(r);
  const ecart = h !== null && fin ? h - fin.total : null;
  return `<tr><th scope="row"><a href="/articles/${a.slug}/">${esc(a.titre)}</a></th><td>${q?.versions?.length ?? 1}</td><td>${v1 ? `${v1.total} (${v1.decision})` : "?"}</td><td>${fin ? `${fin.total} (${fin.decision})` : "?"}</td><td>${h !== null ? `${h} (${esc(r.decision ?? "")})` : '<span class="attente">en attente</span>'}</td><td>${ecart !== null ? (ecart > 0 ? "+" : "") + ecart : "?"}</td><td>${esc(r?.ecarts ?? "")}</td></tr>`;
});
const appels = journal.filter((e) => e.agent);
const cout = appels.reduce((s, e) => s + (e.cout_usd ?? 0), 0);
const jetons = appels.reduce((s, e) => s + (e.jetons_entree ?? 0) + (e.jetons_sortie ?? 0), 0);
const executions = new Set(journal.map((e) => e.execution)).size;
const derniers = journal.slice(-25).reverse();
const lignesJournal = derniers.map((e) => `<tr><td><time datetime="${e.date}">${new Date(e.date).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })}</time></td><td>${esc(e.etape)}</td><td>${esc(e.slug ?? e.sujet ?? "")}</td><td>${esc(e.modele ?? "")}${e.version_consignes ? ` · ${esc(e.version_consignes)}` : ""}</td><td>${e.jetons_entree ? `${e.jetons_entree} / ${e.jetons_sortie}` : ""}</td><td>${e.score !== undefined ? `${e.score}/100 ${esc(e.decision)}` : e.briefs ? `${e.briefs.length} brief(s), ${e.signaux} signaux` : e.reussis !== undefined ? `${e.reussis}/${e.total} cas réussis` : ""}</td><td>${esc(e.execution)}</td></tr>`);
const lignesEvals = evals.map((e) => `<tr><td>${esc(e.agent)}</td><td>${esc(e.version)}</td><td>${esc(e.modele)}</td><td>${dateFr(e.date)}</td><td class="${e.reussis === e.total ? "ok" : "ko"}">${e.reussis}/${e.total}</td><td>${e.cas.filter((c) => !c.reussi).map((c) => esc(c.id)).join(", ") || "aucun"}</td></tr>`);
const lignesBanc = bancs.flatMap((b) => b.resultats.map((r) => `<tr><td>${dateFr(b.date)}</td><td>${esc(r.version_article)}</td><td>${esc(r.question)}</td><td>${esc(r.ia)}</td><td>${r.cite}/${r.essais}</td><td>${r.definition_reprise}/${r.essais}</td></tr>`));

ecrire("/coulisses/", page({
  chemin: "/coulisses/",
  titre: "Coulisses : la chaîne de production en direct",
  description: "Chaîne de production, notes des agents et des humains, journal des exécutions, tests des agents et banc de citabilité.",
  contenu: `<p class="surtitre">Transparence</p><h1>Coulisses</h1>
<p class="chapeau prose">Tout ce que fait la chaîne est tracé ici, mis à jour à chaque publication : qui a fait quoi, avec quel modèle, pour quel coût, et où l'humain a tranché.</p>
<ul class="chiffres">
<li><strong>${articles.length}</strong> article(s) publié(s)</li>
<li><strong>${executions}</strong> exécution(s) de la chaîne</li>
<li><strong>${appels.length}</strong> appel(s) d'agents</li>
<li><strong>${jetons.toLocaleString("fr-FR")}</strong> jetons</li>
<li><strong>${cout.toFixed(2).replace(".", ",")} $</strong> coût total estimé</li>
</ul>
<h2>La chaîne en dix étapes</h2>
<ol class="chaine">${ETAPES.map(([t, d, o, h]) => `<li${h ? ' class="humain"' : ""}><strong>${t}</strong> ${d}<small>${o}</small></li>`).join("")}</ol>
<h2>Pré-qualification : l'agent et l'humain</h2>
<p class="prose">Même grille sur 100 (seuils : ${grille.seuils.publier} pour publier, ${grille.seuils.reviser} pour réviser ; un bloquant fait rejeter). Écart = note humaine − note de l'agent.</p>
<div class="tableau"><table><caption>Notes par article</caption><thead><tr><th scope="col">Article</th><th scope="col">Versions</th><th scope="col">Agent v1</th><th scope="col">Agent final</th><th scope="col">Humain</th><th scope="col">Écart</th><th scope="col">Qui avait raison ?</th></tr></thead>
<tbody>${lignesArticles.join("") || '<tr><td colspan="7" class="attente">Aucun article pour l\'instant.</td></tr>'}</tbody></table></div>
<h2>Tests des agents</h2>
<p class="prose">Chaque version de consignes est rejouée sur huit cas, dont un piège et une tentative d'injection.</p>
<div class="tableau"><table><caption>Jeux de test</caption><thead><tr><th scope="col">Agent</th><th scope="col">Consignes</th><th scope="col">Modèle</th><th scope="col">Date</th><th scope="col">Réussis</th><th scope="col">Cas échoués</th></tr></thead>
<tbody>${lignesEvals.join("") || '<tr><td colspan="6" class="attente">Aucun test exécuté pour l\'instant.</td></tr>'}</tbody></table></div>
<h2>Banc d'essai de citabilité</h2>
<p class="prose">Trois questions du panel, notre article mêlé à trois sources publiques anonymisées, cinq essais par question dans deux IA : notre article est-il cité, notre définition reprise ?</p>
<div class="tableau"><table><caption>Résultats du banc d'essai</caption><thead><tr><th scope="col">Date</th><th scope="col">Version</th><th scope="col">Question</th><th scope="col">IA</th><th scope="col">Article cité</th><th scope="col">Définition reprise</th></tr></thead>
<tbody>${lignesBanc.join("") || '<tr><td colspan="6" class="attente">Banc d\'essai pas encore exécuté.</td></tr>'}</tbody></table></div>
<h2>Journal des exécutions</h2>
<div class="tableau"><table><caption>25 derniers événements</caption><thead><tr><th scope="col">Date</th><th scope="col">Étape</th><th scope="col">Sujet</th><th scope="col">Modèle · consignes</th><th scope="col">Jetons entrée / sortie</th><th scope="col">Résultat</th><th scope="col">Exécution</th></tr></thead>
<tbody>${lignesJournal.join("") || '<tr><td colspan="7" class="attente">Journal vide.</td></tr>'}</tbody></table></div>`,
}));

// ------------------------------------------------------------ 404, fichiers statiques
fs.writeFileSync(path.join(DIST, "404.html"), page({ chemin: "/404", titre: "Page introuvable", description: "Page introuvable.", contenu: `<div class="prose"><h1>Page introuvable</h1><p><a href="/">Retour aux articles</a></p></div>` }));
fs.copyFileSync(chemin("site", "style.css"), path.join(DIST, "style.css"));
for (const f of fs.readdirSync(chemin("public"))) fs.copyFileSync(chemin("public", f), path.join(DIST, f));
console.log(`Site généré dans dist/ : ${articles.length} article(s), ${fs.readdirSync(DIST).length} entrées.`);
