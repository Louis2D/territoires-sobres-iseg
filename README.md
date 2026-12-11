# Territoires sobres : usine à contenus responsable (cas pratique 2, ISEG)

Blog « bac à sable » **non indexé** sur l'énergie, l'air et les données des communes, alimenté par une chaîne automatisée **veille → brief → rédaction → pré-qualification → validation humaine → publication Vercel**, entièrement tracée.

> Le blog traite des sujets, jamais des entreprises : aucune mention ni lien vers les entreprises du cas.

## La chaîne en un schéma

```
 lundi 7 h (cron)                       humain                     GitHub Actions                         humain              Vercel
┌──────────────┐  Issue    ┌──────────────────────┐  label   ┌──────────────────────────────┐   PR   ┌─────────────────┐ merge ┌──────────┐
│ 1-2 Veille    │ ───────▶ │ 3 Brief proposé       │ ───────▶ │ 4 Recherche (liste blanche)  │ ─────▶ │ 6-7 Relecture    │ ────▶ │ 8 Publié │
│ RSS + carte   │ « brief: │ validé, sources       │ « brief: │ 5 Rédaction (Haiku)          │ aperçu │ sur l'aperçu,    │       │ noindex  │
│ des sujets    │ proposé »│ corrigées             │ validé » │ 6 Pré-qualif. (Sonnet) + code│ Vercel │ note humaine,    │       │ vérifié  │
│ → briefeur    │          │ (resp. éditorial)     │          │   révision auto si < 75      │        │ contrôles verts  │       │          │
└──────────────┘          └──────────────────────┘          └──────────────────────────────┘        └─────────────────┘       └──────────┘
                                                                                                                       10 Banc de citabilité (2 IA × 5 essais)
```

| Étape | Outil | Pourquoi ce choix |
|---|---|---|
| Veille, planification | `pipeline/veille.mjs` dans **GitHub Actions** (cron) | Gratuit sur dépôt public, versionné, journalisé ; pas de compte supplémentaire (Make/Zapier). |
| File d'attente des briefs | **Issues GitHub** (labels `brief:proposé` → `brief:validé`) | Remplace le tableur : historique, commentaires, validation nominative (l'auteur du label est tracé). |
| Briefeur, rédacteur | **API Claude, Haiku 5.5** | Moins d'un centime par article, quelques secondes par appel, sortie JSON contrainte par schéma. Gemini Flash gratuit a été essayé : 2 min par appel et surcharges (503). |
| Pré-qualificateur | **API Claude, Sonnet 5.5** (effort « low » depuis la v2) | Modèle différent et plus capable que le rédacteur : contrôle indépendant. Coût réel : 0,06 à 0,15 $ par article, révision comprise (voir `data/journal.jsonl`). |
| Banc de citabilité | **Gemini Flash + Claude Haiku** | Deux IA de deux fournisseurs, comme demandé ; 15 appels Gemini gratuits. |
| Contrôles bloquants | `pipeline/controles.mjs`, vérification obligatoire sur la PR | La relecture humaine devient une condition technique, pas une bonne intention. |
| Publication | **Vercel** (Hobby), aperçu automatique par PR | L'humain relit l'article rendu avant de fusionner. |
| Mesure | `pipeline/banc.mjs` | Livrable 7 automatisé, v1 contre version finale. |

## Ce qui correspond à chaque livrable

| Livrable | Où |
|---|---|
| 1. Ligne éditoriale | `config/ligne-editoriale.yml` (lecteur, promesse, carte 1 pilier + 4 satellites issue du panel cas 1, glossaire de 10 termes, sources de référence), page `/glossaire/` |
| 2. Chaîne de production | Ce README, page `/coulisses/`, `.github/workflows/` |
| 3. Trois agents | `agents/<agent>/fiche.md`, `v1.md` (puis `v2.md`), `tests.yml` · résultats dans `data/evals/` |
| 4. Pré-qualification | `agents/grille.yml`, `data/qualifications/` (agent, toutes versions), `data/revues-humaines/` (humain), tableau des écarts dans `/coulisses/` |
| 5. Automatisation | Workflows `veille`, `redaction`, `controles`, `verif-deploiement` · preuves : onglet Actions + `data/journal.jsonl` (jetons, coût) |
| 6. Blog | `content/articles/`, `site/build.mjs` (HTML sans JS, BlogPosting + FAQPage, noindex triple verrou, bandeau, page À propos) |
| 7. Banc de citabilité | Workflow `banc-citabilite`, `data/banc/` |
| Annexe IA | `data/qualifications/*.json` (prompts et réponses complètes de chaque version), `data/evals/*.json`, `data/journal.jsonl` |

## Mise en route (une fois, environ 15 minutes)

1. **Clés API** (à coller vous-même, jamais dans le code) : Claude sur [platform.claude.com](https://platform.claude.com) (1 $ de crédit suffit pour tout le projet) ; Gemini sur [aistudio.google.com](https://aistudio.google.com/apikey) (gratuit, pour le banc de citabilité seulement).
2. **Secrets GitHub** (Settings → Secrets and variables → Actions) : `GEMINI_API_KEY`, `ANTHROPIC_API_KEY`, `MARQUES_INTERDITES` (noms de l'entreprise et de ses produits, séparés par des virgules).
3. **Autoriser les Pull Requests par Actions** : Settings → Actions → General → *Workflow permissions* : « Read and write » + « Allow GitHub Actions to create and approve pull requests ».
4. **Vercel** : se connecter avec GitHub, *Add New Project*, importer le dépôt (les réglages viennent de `vercel.json`). Mettre l'URL obtenue dans `blog.url` de la config.
5. **Protéger `main`** : Settings → Branches → règle sur `main` : *Require a pull request* + *Require status checks* → `controles`.
6. **Équipe** : remplacer les `[à compléter]` de `config/ligne-editoriale.yml` par les vrais noms.
7. Vérifier le bac à sable : `curl -I https://<projet>.vercel.app` doit renvoyer `x-robots-tag: noindex, nofollow` (le workflow `verif-deploiement` le refait à chaque déploiement, avec Lighthouse).

## Utilisation au quotidien

1. Actions → **veille** → *Run workflow* (ou attendre lundi) : des Issues « Brief : … » apparaissent.
2. Le responsable éditorial relit le brief, corrige le bloc YAML, coche les points à vérifier, puis ajoute le label **`brief:validé`**.
3. En 2 à 4 minutes, une **Pull Request** arrive avec l'article, la note de l'agent, les faits vérifiés et un aperçu Vercel. Si l'agent a jugé la v1 insuffisante, elle a déjà été réécrite une fois ; si elle reste bloquée, la PR est en brouillon.
4. Un relecteur vérifie les faits, corrige le Markdown si besoin, remplit `data/revues-humaines/<slug>.yml` et les champs `relu_par` / `valide_par`. Les contrôles passent au vert : **fusion = publication**.

## En local

```bash
npm install
cp .env.example .env     # puis remplir les clés
npm run veille -- --max 1
npm run rediger -- --brief data/briefs/<fichier>.md
npm run evals -- redacteur v1
npm run build && npm run controles -- --site
```

`LLM_SIMULATION=1` fait tourner toute la chaîne sans appel d'IA (données fictives de test) pour vérifier la plomberie.

## Règles du bac à sable respectées

- `X-Robots-Tag: noindex, nofollow` (vercel.json) + `<meta name="robots">` sur chaque page + `robots.txt` `Disallow: /`
- Bandeau « Projet pédagogique ISEG » sur chaque page, page À propos (méthode, IA, équipe)
- Une source en liste blanche pour chaque fait ; `[à sourcer]` interdit en publication
- Aucune marque (contrôlée trois fois : consignes, contrôle automatique après rédaction, contrôle de la PR)
- **Verrou de mise en ligne** (`pipeline/build-vercel.mjs`) : le build de production Vercel relance tous les contrôles (relecture humaine nommée, fiche de notes, sources, marques, noindex, bandeau). En cas d'échec, le déploiement est refusé et la version précédente reste en ligne, quel que soit l'auteur du commit. L'aperçu d'une PR se construit quand même, avec un avertissement, car il sert à la relecture.
- Réglages du dépôt : GitHub Actions peut ouvrir les PR d'articles ; `main` est protégée contre la suppression et la réécriture d'historique. Une règle « PR obligatoire » n'a pas été retenue : sur un dépôt personnel, GitHub ne permet pas d'en exempter les commits automatiques du journal, et le verrou Vercel bloque déjà toute publication non conforme.
- Robot de veille qui s'annonce honnêtement : un site qui le refuse est retiré de la veille, pas contourné
- Mise hors ligne : supprimer le projet Vercel
