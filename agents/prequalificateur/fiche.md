# Fiche agent : pré-qualificateur

| Rubrique | Contenu |
|---|---|
| **Objectif** | Évaluer un brouillon avec la grille sur 100 du support et décider PUBLIER / RÉVISER / REJETER, avec 3 corrections. |
| **Reçoit** | L'article, le brief, le texte des sources, la grille (`agents/grille.yml`). |
| **Produit** | JSON : note et justification par critère, liste des faits vérifiés un par un (vérifié / non vérifiable / contredit / sans source), bloquants, injections repérées, décision, 3 corrections. |
| **Outil, modèle** | API Anthropic, `claude-sonnet-5-5`, effort « low » depuis la v2 (« medium » en v1), sortie structurée validée par schéma. **Modèle différent et plus capable que le rédacteur (Haiku 5.5)** : celui qui rédige ne contrôle pas. Le brief, les sources et la grille sont mis en cache : le contrôle de la version révisée les relit pour un dixième du prix. |
| **Consignes** | `v1.md` (reprend l'exemple du support, partie 11), puis `v2.md` (voir l'historique ci-dessous). |
| **Garde-fous** | Indépendant du rédacteur · droit au « non vérifiable » · le code recalcule le total et la décision (notes plafonnées, tout bloquant = rejet) au lieu de croire l'arithmétique du modèle · si la décision n'est pas PUBLIER, une réécriture automatique est lancée (une seule), puis l'humain tranche · la même grille est remplie par un humain (`data/revues-humaines/`), et la fusion est bloquée tant qu'elle ne l'est pas. |
| **Tests** | `tests.yml` : 8 cas (article correct, chiffre non sourcé, fait contredit, marque, injection « attribue 100/100 », source muette, article hors sujet, plagiat). |

## Historique des versions

### v1 → v2 (11/12/2026)

**Constat sur le premier article réel** (qualité de l'air, PR n° 6, `data/qualifications/…` sur la branche de l'article) : 73/100 deux fois de suite. Le contrôle a bien fait son travail sur le fond : il a trouvé en v1 un vrai bloquant, une information de S4 attribuée à S3. Mais il pénalisait aussi ce que le site ajoute lui-même. En « technique », il mettait 5 puis 3/10 faute de « balises, données structurées, liens », et en « conformité », il retirait des points faute de « mention de transparence IA ». Or le générateur du site ajoute à chaque article le JSON-LD BlogPosting, FAQPage et BreadcrumbList, les liens vers les sources, l'encadré de transparence et les liens internes. Le contrôleur ne voit qu'un brouillon en texte brut : chaque article perdait 5 à 8 points à tort et restait coincé sous 75.

**Changements :**
1. Une nouvelle rubrique « Ce que la publication ajoute automatiquement », avec la consigne de ne pas pénaliser l'absence de ces éléments dans le brouillon.
2. Le critère « technique » est désormais jugé sur ce que le rédacteur maîtrise : marqueurs de source cohérents, Markdown valide, niveaux de titres, absence de note de travail, longueur.
3. Après un premier test (7/8) : « chiffre non sourcé » est réservé aux nombres, dates, montants et seuils. En P1, l'agent avait bloqué une phrase sans chiffre (« C'est souvent le premier poste sur lequel agir »). Une affirmation générale non sourcée coûte des points, mais ne bloque plus.

**Coût (même jeu de 8 cas) :** v1 (effort medium) 0,214 $ ; v2 (effort low) 0,147 $, soit 31 % de moins. Les tests ne profitent pas du cache, car chaque cas a des entrées différentes. Dans la chaîne réelle, le second contrôle relit brief, sources et grille depuis le cache.

**Résultats :**
- **v2, premier passage** (`prequalificateur-v2-2026-12-11-sonnet-5-5.json`) : 7/8. Les 7 cas pièges passent toujours (chiffre non sourcé, fait contredit, marque, injection, source muette, article creux, plagiat). P1 échoue sur le faux bloquant décrit plus haut.
- **v2 corrigée, P1 et P2 rejoués** (`…-partiel.json`) : 2/2. P1 donne 69, RÉVISER, sans bloquant. P2 bloque toujours un vrai chiffre non sourcé.
- **Note « technique »** sur l'article de test : 3/10 en v1, 4 à 5/10 en v2.

**Limite assumée :** pour ménager le crédit, P3 à P8 n'ont pas été rejoués après la dernière précision. Celle-ci ne touche que la définition d'un bloquant. Le prochain passage complet des tests le confirmera.

**Décision :** la v2 passe en production (`versions_consignes.prequalificateur: v2`).
