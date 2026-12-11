---
titre: Comment une commune peut-elle suivre la qualité de l'air sur son territoire ?
description: "Méthode en quatre étapes pour suivre la qualité de l'air communale
  avec les données publiques : indice ATMO, prévisions, alertes et limites."
slug: comment-une-commune-peut-elle-suivre-la-qualite-de-l-air-sur
sujet_id: air
type: satellite
question: Comment une commune peut-elle suivre la qualité de l'air sur son territoire ?
definition: L'indice ATMO est un qualificatif quotidien de la qualité de l'air,
  calculé par commune ou intercommunalité à partir de cinq polluants réglementés
  [S1].
essentiel:
  - L'indice ATMO est un qualificatif quotidien de la qualité de l'air, calculé
    pour chaque commune ou intercommunalité à partir de cinq polluants [S1].
  - "L'indice ne couvre pas tout : il ignore les effets cocktails et les
    polluants non réglementés, et décrit une situation de fond [S1]."
  - Pour suivre sa commune, il suffit de consulter chaque jour l'indice et sa
    prévision, publiés à 14 heures [S1][S2].
date_publication: 2026-12-11
date_mise_a_jour: 2026-12-11
auteurs:
  - "[à compléter]"
  - "[à compléter]"
  - "[à compléter]"
  - "[à compléter]"
relu_par: "[à compléter]"
valide_par: "[à compléter]"
sources:
  - id: S1
    url: https://www.atmo-france.org/article/lindice-atmo
    editeur: Atmo France, fédération des AASQA
    consultee_le: 2026-12-11
  - id: S2
    url: https://www.atmo-france.org/
    editeur: Atmo France, fédération des AASQA
    consultee_le: 2026-12-11
  - id: S3
    url: https://www.lcsqa.org/fr
    editeur: Laboratoire central de surveillance de la qualité de l'air
    consultee_le: 2026-12-11
  - id: S4
    url: https://www.prevair.org/
    editeur: Prev'Air, plateforme nationale de prévision
    consultee_le: 2026-12-11
faq:
  - question: Un indice « bon » veut-il dire que l'air est sain partout dans la commune ?
    reponse: Non. L'indice décrit une situation de fond, éloignée des axes de trafic
      routier [S1]. Il ne tient pas compte des effets cocktails ni des polluants
      non réglementés [S1]. Il ne couvre donc pas chaque rue.
  - question: Faut-il attendre un épisode de pollution pour agir ?
    reponse: Non. Il n'existe pas de corrélation directe entre l'indice ATMO et les
      épisodes de pollution [S1]. Un suivi régulier de l'indice donne une
      tendance locale. Les alertes se consultent à part, dans Vigilance
      atmosphérique [S4].
  - question: Quelle différence entre une AASQA et le LCSQA ?
    reponse: Les AASQA sont régionales et diffusent l'indice [S1][S2]. Le LCSQA
      coordonne techniquement le dispositif national et veille à la fiabilité
      des mesures [S3]. Pour une commune, l'interlocuteur de terrain est donc
      l'AASQA de sa région.
  - question: Peut-on attribuer une baisse de l'indice à une action communale ?
    reponse: Pas avec ces seules données. L'indice est calculé à l'échelle de la
      commune ou de l'intercommunalité [S1]. Il décrit une situation de fond,
      éloignée des axes de trafic [S1], et le calcul intègre des prévisions météorologiques
      [S1].
a_sourcer:
  - Coordonnées et couverture de l'AASQA régionale de la commune.
  - Confirmation, auprès de l'AASQA, de la consultation de l'indice par adresse
    sur le site d'Atmo France.
  - Moment de consultation recommandé pour les alertes, à confirmer auprès d'une
    AASQA.
ia:
  redacteur:
    modele: claude-haiku-5-5
    consignes: v2
  prequalificateur:
    modele: claude-sonnet-5-5
    consignes: v2
qualification:
  score_agent: 75
  decision_agent: RÉVISER
  versions: 2
brief_issue: 4
---

## Qu'est-ce que l'indice ATMO et quels polluants mesure-t-il ?

L'indice ATMO résume chaque jour la qualité de l'air en un qualificatif, du « bon » à l'« extrêmement mauvais » [S1]. Les Associations agréées de surveillance de la qualité de l'air (AASQA) le calculent et le publient chaque jour [S1].

Il repose sur cinq polluants réglementés [S1] :

- PM10 : particules fines de moins de 10 micromètres [S1].
- PM2.5 : particules fines de moins de 2,5 micromètres [S1].
- NO2 : dioxyde d'azote, un gaz [S1].
- Ozone (O3) [S1].
- SO2 : dioxyde de soufre, un gaz [S1].

Pour chaque polluant, un sous-indice est calculé à partir de la concentration maximale relevée sur le territoire. Le qualificatif final est le plus négatif des cinq [S1]. Un arrêté du 10 juillet 2020 encadre cet indice [S1].

## Qui mesure la qualité de l'air en France et à quelle échelle ?

Les AASQA sont les organismes de référence de la surveillance de la qualité de l'air [S2]. Elles diffusent l'indice à l'échelle régionale [S1]. L'indice est calculé pour chaque commune, ou au maximum pour une intercommunalité [S1].

L'indice combine les mesures des stations de fond et une modélisation [S1]. Le Laboratoire central de surveillance de la qualité de l'air (LCSQA) coordonne techniquement le dispositif national. Il assure la fiabilité des mesures, comme l'exigent les directives européennes [S3].

Prev'Air, plateforme nationale de prévision gérée par l'INERIS, produit des prévisions d'ozone, de dioxyde d'azote et de particules, du jour courant jusqu'à J+5 sur la métropole [S4].

## Comment consulter les données de sa commune au quotidien ?

L'indice du jour et sa prévision pour le lendemain sont publiés chaque jour à 14 heures [S1]. Le site d'Atmo France indique aussi une mise à jour quotidienne à 14 heures [S2]. Chaque AASQA diffuse l'indice sur son site à l'échelle régionale, et le site d'Atmo France permet de le consulter à l'échelle nationale ou près de chez soi [S1].

Ce suivi ne demande aucun matériel de mesure. La méthode en quatre étapes figure à la fin de l'article.

## Que signifie la prévision et quand consulter les alertes de pollution ?

La prévision indique le qualificatif attendu pour le lendemain [S1]. Les prévisions nationales reposent sur des modèles de calcul [S4]. Ce sont donc des estimations, pas des mesures.

Vigilance atmosphérique permet de consulter en temps réel les épisodes de pollution déclarés et les procédures préfectorales en cours [S4]. Il n'existe pas de corrélation directe entre l'indice ATMO et les épisodes de pollution [S1].

Les sources ne fixent pas de fréquence de consultation des alertes. La commune peut choisir une vérification quotidienne, par exemple après la mise à jour de 14 heures.

## Quelles limites faut-il connaître avant de tirer des conclusions locales ?

L'indice ne prend pas en compte les effets cocktails ni les polluants non réglementés, comme les particules ultrafines ou les pollens [S1]. Il décrit une situation de fond, éloignée des sources spécifiques comme les axes de trafic routier [S1].

Il ne reflète donc pas l'air d'une rue très circulée. Le calcul intègre des prévisions météorologiques [S1], si bien que le qualificatif d'un jour dépend aussi de la météo.

Une tendance sur plusieurs semaines est plus parlante qu'un seul jour. Une variation ne peut pas être attribuée à une action communale sans analyse complémentaire.

## Quelles étapes suivre pour mettre en place un suivi communal ?

### Les quatre étapes

1. Désigner une personne référente qui consulte chaque jour, après 14 heures, le site d'Atmo France ou celui de l'AASQA de la région [S1][S2].
2. Noter dans un tableau mensuel le qualificatif du jour et celui du lendemain pour la commune [S1].
3. Faire valider la lecture des données par l'AASQA de sa région, expertise de référence [S2].
4. Présenter au conseil municipal les données, leur source et leurs limites [S1].

### Les indicateurs à retenir

Le tableau suivant résume, pour chaque indicateur, sa source, sa fréquence de mise à jour et son usage en conseil municipal.

| Indicateur | Source | Fréquence de mise à jour | Usage en conseil municipal |
|---|---|---|---|
| Indice ATMO du jour | AASQA régionale [S1] | Quotidienne, publiée à 14 h [S1] | Suivre l'état de fond de la commune |
| Prévision du lendemain | AASQA régionale [S1] | Quotidienne, publiée à 14 h [S1] | Anticiper les journées dégradées |
| Prévisions Prev'Air | Prev'Air [S4] | Quotidienne, jusqu'à J+5 [S4] | Repère national, non local |
| Épisodes et procédures | Vigilance atmosphérique [S4] | Temps réel [S4] | Signaler les épisodes déclarés |

### Check-list pour le conseil municipal

- Source des données : AASQA régionale, via Atmo France [S1][S2].
- Échelle : commune ou intercommunalité [S1].
- Limites : situation de fond, polluants non réglementés non pris en compte [S1].
- Qualificatif écrit en toutes lettres, jamais seulement une couleur.
- Distinction entre prévision et mesure [S4].
- Alertes : consultation de Vigilance atmosphérique [S4].
