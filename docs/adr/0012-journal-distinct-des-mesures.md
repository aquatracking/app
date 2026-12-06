# 0012 — Le journal est distinct des mesures

- **Statut** : acceptée (2026-12)

## Contexte
Une mesure et une entrée du journal sont toutes deux datées, rattachées à un vivarium et parfois chiffrées : un changement d'eau a un volume, un ajout de produit une dose. On pourrait donc ranger les deux dans une même table d'événements, ou faire du volume d'eau changé un type de mesure du catalogue, qui aurait alors tuile, graphe et plage cible sans rien écrire.

## Décision
- Une **mesure** décrit l'**état** du bac : la valeur d'un paramètre à un instant, observée par un test ou un capteur. Elle se compare à une plage cible, se trace en courbe et sa dernière valeur résume le bac.
- Une **entrée du journal** décrit ce qui a été **fait** au bac, ou ce qui lui est arrivé : un fait, avec une catégorie et les champs propres à sa catégorie. Elle n'a ni plage cible ni « dernière valeur », et se place sur un graphe comme un repère, pas comme un point de courbe.
- Elles vivent dans deux tables (`measures`, `log_entries`) et ne se convertissent pas l'une en l'autre. Un nombre attaché à une entrée (volume, dose) reste un champ de l'entrée et ne devient jamais un type de mesure.

## Alternatives écartées
- **Table d'événements commune** : une ligne pourrait être une mesure ou une action. Chaque requête de mesures devrait filtrer les actions, l'index unique (`vivarium_id`, `measure_type_id`, `measured_at`) ne s'appliquerait plus, et les champs propres aux catégories rendraient la table creuse.
- **Volume changé ou dose comme type de mesure** : on gagnerait la tuile et le graphe. Mais une « dernière valeur » de changement d'eau n'est pas un état du bac, une plage cible n'y a pas de sens, et deux changements d'eau dans la même minute seraient interdits. Le relevé, prévu pour des tests, se remplirait d'actions.

## Conséquences
- Relier une évolution à une action passe par les repères du journal sur les graphes (feature « Journal sur les graphes »), pas par un graphe de l'action.
- Un total ou un rythme d'actions (litres changés par mois) se calcule depuis le journal, s'il est un jour demandé.
- Une note attachée à un relevé reste une question ouverte. Si elle est retenue, ce sera une entrée du journal au même instant, pas un attribut de mesure ([ADR 0006](0006-releve-sans-entite.md)).
