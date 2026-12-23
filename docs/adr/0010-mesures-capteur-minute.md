# 0010 — Mesures de capteur à la minute, priorité à la saisie humaine

- **Statut** : acceptée (2026-12)

## Contexte
Les capteurs ([spec 12](../features/12-sensors.md)) envoient des mesures sans intervention humaine, par exemple depuis Home Assistant à chaque changement d'état, parfois plusieurs fois par minute. La spec 06 annonçait qu'elles « garderaient leur précision à la seconde ».

Une mesure est un type, une valeur et un instant, et un index unique (`vivarium_id`, `measure_type_id`, `measured_at`) interdit deux mesures du même type au même instant ([ADR 0006](0006-releve-sans-entite.md)). Les relevés manuels sont tronqués à la minute. Un capteur et un relevé peuvent donc viser la même minute pour le même type.

L'historique liste les relevés, groupés par minute, et sert à les corriger. Un capteur qui envoie chaque minute y ajouterait 1 440 lignes par jour et par paramètre.

## Décision
- **L'instant d'une mesure de capteur est celui de la réception, tronqué à la minute.** Un nouvel envoi du même type dans la même minute **remplace** la valeur : le dernier gagne. L'appareil ne fournit pas l'instant.
- **L'index unique reste commun à toutes les sources** : un type n'a qu'une valeur par minute sur un vivarium.
- **La saisie humaine gagne dans les deux sens** : un envoi de capteur sur une minute qui a une mesure manuelle du même type est ignoré ; un relevé sur une minute qui a une mesure de capteur du même type la remplace, sans conflit.
- **Les mesures de capteur ne sont pas des relevés** : elles n'apparaissent pas dans l'historique par défaut ni dans le « dernier relevé », seulement à part (derrière un filtre de source, puis dans l'onglet « Capteurs » d'Activité, une ligne par jour, [20](../features/20-activity.md#mesures-de-capteur)), et ne se corrigent pas (elles se suppriment).

## Alternatives écartées
- **Précision à la seconde** : plus fidèle, mais rien ne borne le volume (un appareil bavard multiplie les lignes sans information utile pour un bac, dont les paramètres varient en minutes ou en heures), et il faudrait un autre moyen de dédoublonner les envois répétés.
- **Index unique par source** (`… , source`) : une minute pourrait avoir une valeur manuelle et une valeur de capteur du même type. La dernière valeur, les tuiles et les graphes devraient alors choisir entre deux valeurs au même instant, et l'index ne suffirait plus à les lire dans l'ordre.
- **Capteur prioritaire sur l'humain** : une saisie faite exprès (contrôle avec un test en gouttes) disparaîtrait en silence à l'envoi suivant.
- **Mesures de capteur dans l'historique des relevés** : il deviendrait illisible, et le « dernier relevé » dirait « il y a 1 min » même sans test depuis des semaines.

## Conséquences
- Au plus 1 440 mesures par jour, par type et par vivarium, quel que soit le rythme d'envoi. La mini-courbe des tuiles doit agréger au-delà de 100 points ([spec 12](../features/12-sensors.md#affichage-07-10)).
- Les deux remplacements sont **atomiques** : jamais une suppression suivie d'une insertion, qui laisserait un envoi concurrent s'intercaler et faire échouer le relevé sur l'index unique.
  - L'envoi d'un capteur s'écrit `INSERT … ON CONFLICT … DO UPDATE SET value, device_id … WHERE measures.source = 'device'` : la base tranche les envois concurrents, et une mesure manuelle n'est jamais mise à jour.
  - La création et la modification d'un relevé (y compris son déplacement) écrivent chaque mesure par `INSERT … ON CONFLICT … DO UPDATE SET value, source = 'manual', device_id = NULL … WHERE measures.source = 'device'`. Une ligne non écrite signale une mesure manuelle déjà présente : c'est le seul conflit du relevé.
- Un relevé n'est fait que de mesures manuelles : sa lecture, sa modification et sa suppression filtrent sur `source = 'manual'`.
- Une mesure ignorée parce qu'une saisie manuelle existe n'est pas une erreur : la minute suivante est enregistrée.
- Une valeur renvoyée sans avoir été mesurée à nouveau paraît fraîche : c'est à l'appareil de ne pas renvoyer une valeur périmée. Le guide Home Assistant n'envoie périodiquement que si la sonde a transmis une valeur dans les 30 dernières minutes ([spec 12](../features/12-sensors.md#guide-home-assistant)).
- Un appareil qui envoie des mesures en différé (mémoire tampon, coupure réseau) n'est pas pris en charge : il faudrait laisser l'appareil fournir l'instant, et revoir cette ADR.
