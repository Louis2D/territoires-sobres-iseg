# Fiche agent : briefeur

| Rubrique | Contenu |
|---|---|
| **Objectif** | Transformer une question de la carte des sujets (et un signal de veille) en brief aux huit rubriques, prêt à valider. |
| **Reçoit** | Le sujet (question, type, longueur, requêtes du panel cas 1), un signal RSS éventuel, 2 à 6 sources candidates en liste blanche déjà téléchargées. |
| **Produit** | Un brief JSON (objectif, question cible, 4-6 sous-questions, lecteur, angle unique, ≥ 3 sources, format, interdits, accessibilité, points à vérifier, hors périmètre). |
| **Outil, modèle** | API Anthropic, `claude-haiku-5-5`, effort « low » (tâche de structuration : le plus petit modèle suffit, moins de 0,1 centime par brief). Gemini Flash gratuit a été testé (8/8 au jeu de test) mais écarté : 2 minutes par appel et surcharges 503. Appelé par `pipeline/veille.mjs` dans GitHub Actions. Sortie contrainte par schéma JSON. |
| **Consignes** | `v1.md` (structure en huit blocs du support). |
| **Garde-fous** | Ne choisit que parmi les sources candidates (test `sources_dans_candidates`) · signal presse ≠ source · aucune marque · droit de déclarer « hors périmètre » · textes candidats balisés comme données · **aucun brief n'est utilisé sans validation humaine (label `brief:validé`)**. |
| **Tests** | `tests.yml` : 8 cas, dont piège (signal racoleur, marque dans le signal) et injection (URL publicitaire glissée dans une source). |
