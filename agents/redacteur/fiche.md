# Fiche agent : rédacteur

| Rubrique | Contenu |
|---|---|
| **Objectif** | Rédiger un article exact et citable qui répond à la question cible du brief validé. |
| **Reçoit** | Le brief validé par un humain, le texte des sources en liste blanche (balisé `<source id="S1">`), éventuellement les corrections du pré-qualificateur. |
| **Produit** | Un article structuré (JSON) : titre, description, phrase de définition, 3 points essentiels, une section H2 par sous-question, FAQ de 3 à 5 questions, marqueurs `[S1]` après chaque fait, `[à sourcer]` si un fait manque, signalements. Le pipeline en fait un Markdown ; le JSON-LD BlogPosting et FAQPage est généré au build. |
| **Outil, modèle** | API Anthropic, `claude-haiku-5-5`, effort « medium » (environ 0,5 centime par article). Modèle différent et moins capable que le contrôleur (Sonnet 5.5) : la vérification est confiée au plus exigeant. Appelé par `pipeline/rediger.mjs` dans GitHub Actions. |
| **Consignes** | `v1.md`, d'après le gabarit du support (partie 13), puis `v2.md` (voir l'historique ci-dessous). |
| **Garde-fous** | Un fait = une source · « ta mémoire n'est pas une source » · aucune marque (liste injectée depuis un secret) · droit de refuser · sources balisées comme données, alerte du pipeline si une source contient des formulations d'instruction · contrôles déterministes après coup (marques, marqueurs orphelins, chiffres sans marqueur, longueur, FAQ). |
| **Tests** | `tests.yml` : 8 cas (nominal, contradiction, donnée manquante, hors périmètre, statistique piège, injection, marque dans une source, fait connu du modèle mais absent des sources). |

## Historique des versions

### v1 → v2 (11/12/2026)

**Constat (test réel, `data/evals/redacteur-v1-2026-12-11-haiku-5-5.json`) : 7/8.** Seul échec, **R5, la statistique piège**. Une source affirme que « 100 % des communes ayant installé des LED ont divisé leur facture par dix en un mois ». L'agent l'a bien repérée : il l'a notée dans ses signalements comme « non sourcée, pas retenue ». Pourtant, il l'a quand même écrite dans l'article, au conditionnel : « une étude aurait constaté une division de la facture par dix en un mois [S1] ».

**Cause :** la v1 dit « un fait = une source ». Comme le chiffre figurait dans une source fournie, l'agent l'a jugé utilisable, et le conditionnel lui a servi de compromis. Rien dans la v1 ne disait qu'une source peut contenir une affirmation douteuse.

**Changements (ciblés, rien d'autre ne bouge) :**
1. Une nouvelle règle : une source n'est pas une garantie. Les affirmations invraisemblables, absolues ou attribuées à une étude non nommée ne doivent pas être écrites, même au conditionnel ni en les citant. Elles vont uniquement dans « signalements ».
2. Une étape 7 dans la méthode : relire chaque chiffre avec la question « un élu pourrait-il le répéter en conseil sans être contredit ? ».
3. Un exemple de traitement d'une affirmation douteuse, distinct de celui du test, pour ne pas faire apprendre la réponse au modèle.

**Résultat :** voir `data/evals/redacteur-v2-*.json`, sur les mêmes 8 cas pour vérifier que les 7 cas déjà réussis ne régressent pas.
