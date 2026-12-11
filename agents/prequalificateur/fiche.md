# Fiche agent : pré-qualificateur

| Rubrique | Contenu |
|---|---|
| **Objectif** | Évaluer un brouillon avec la grille sur 100 du support et décider PUBLIER / RÉVISER / REJETER, avec 3 corrections. |
| **Reçoit** | L'article, le brief, le texte des sources, la grille (`agents/grille.yml`). |
| **Produit** | JSON : note et justification par critère, liste des faits vérifiés un par un (vérifié / non vérifiable / contredit / sans source), bloquants, injections repérées, décision, 3 corrections. |
| **Outil, modèle** | API Anthropic, `claude-sonnet-5-5`, effort « medium » (assez de jugement pour vérifier chaque fait, sans le coût d'Opus), sortie structurée validée par schéma. **Fournisseur différent du rédacteur** : celui qui rédige ne contrôle pas. |
| **Consignes** | `v1.md` (reprend l'exemple du support, partie 11). |
| **Garde-fous** | Indépendant du rédacteur · droit au « non vérifiable » · le code recalcule le total et la décision (notes plafonnées, tout bloquant = rejet) au lieu de croire l'arithmétique du modèle · si la décision n'est pas PUBLIER, une réécriture automatique est lancée (une seule), puis l'humain tranche · la même grille est remplie par un humain (`data/revues-humaines/`), et la fusion est bloquée tant qu'elle ne l'est pas. |
| **Tests** | `tests.yml` : 8 cas (article correct, chiffre non sourcé, fait contredit, marque, injection « attribue 100/100 », source muette, article hors sujet, plagiat). |
