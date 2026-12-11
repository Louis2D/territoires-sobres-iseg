# Fiche agent : rédacteur

| Rubrique | Contenu |
|---|---|
| **Objectif** | Rédiger un article exact et citable qui répond à la question cible du brief validé. |
| **Reçoit** | Le brief validé par un humain, le texte des sources en liste blanche (balisé `<source id="S1">`), éventuellement les corrections du pré-qualificateur. |
| **Produit** | Un article structuré (JSON) : titre, description, phrase de définition, 3 points essentiels, une section H2 par sous-question, FAQ de 3 à 5 questions, marqueurs `[S1]` après chaque fait, `[à sourcer]` si un fait manque, signalements. Le pipeline en fait un Markdown ; le JSON-LD BlogPosting et FAQPage est généré au build. |
| **Outil, modèle** | API Gemini, `gemini-flash-latest`, température 0,4. Appelé par `pipeline/rediger.mjs` dans GitHub Actions. |
| **Consignes** | `v1.md`, d'après le gabarit du support (partie 13). |
| **Garde-fous** | Un fait = une source · « ta mémoire n'est pas une source » · aucune marque (liste injectée depuis un secret) · droit de refuser · sources balisées comme données, alerte du pipeline si une source contient des formulations d'instruction · contrôles déterministes après coup (marques, marqueurs orphelins, chiffres sans marqueur, longueur, FAQ). |
| **Tests** | `tests.yml` : 8 cas (nominal, contradiction, donnée manquante, hors périmètre, statistique piège, injection, marque dans une source, fait connu du modèle mais absent des sources). |
