# 0016 — Habitant prévu : la fiche existe dès la prévision

- **Statut** : acceptée (2026-12)
- **Amende** : [ADR 0015](0015-population-calculee-depuis-le-journal.md), sur l'état d'un habitant sans entrée

## Contexte
Les habitants prévus ([18](../features/18-planned-inhabitants.md)) permettent de prévoir l'arrivée, ou la naissance, d'un habitant qui n'est pas encore dans le bac : une espèce, un nombre, une date facultative. La réaliser doit donner un habitant et sa première entrée ; y renoncer ne doit rien laisser.

La vision prévoyait que l'habitant n'existe qu'à son arrivée : la fiche (espèce, nom scientifique, nom, faune ou flore, compté) aurait été portée par l'entrée prévue, et la réalisation aurait créé l'habitant. L'ADR 0015 tient pour **ancien habitant** tout habitant sans entrée.

Le choix fixe le schéma de `planned_entries`, la réalisation d'une prévision et le sens d'un habitant sans entrée : il est difficile à défaire une fois des prévisions saisies.

## Décision
- **La fiche se crée à la prévision.** Prévoir un nouvel habitant crée, dans une transaction, l'habitant (`inhabitants`) et une entrée prévue « habitants » qui le désigne, de mouvement arrivée ou naissance. `planned_entries` ne porte aucune colonne de fiche.
- **L'état « prévu » est calculé**, comme le nombre ([ADR 0015](0015-population-calculee-depuis-le-journal.md)) : un habitant est **prévu** quand il n'a aucune entrée du journal et qu'au moins une arrivée ou naissance prévue le désigne. Il n'est ni actuel ni ancien. Sa première entrée le rend actuel. Rien n'est stocké.
- **Réaliser, c'est une arrivée ordinaire** : l'entrée du journal désigne l'habitant qui existe déjà, avec les règles de la [17](../features/17-population.md) (première entrée avec un nombre, nombre jamais négatif).
- **Renoncer à la dernière prévision supprime la fiche**, dans la même transaction, si l'habitant n'a toujours aucune entrée et que rien d'autre ne le désigne. Rien ne reste d'un projet abandonné.
- **Avant sa première entrée, seules ses arrivées et naissances prévues désignent un habitant prévu** : ni tâche récurrente, ni autre prévision ; ces prévisions ne changent ni de catégorie, ni d'habitant, ni de mouvement hors arrivée et naissance. Ainsi, renoncer à la dernière le supprime toujours.

## Alternatives écartées
- **Fiche sur l'entrée prévue**, habitant créé à l'arrivée (la vision d'origine) : aucun habitant fantôme, mais cinq colonnes de fiche dans `planned_entries`, à ne remplir que pour une arrivée d'un nouvel habitant ; un nom affiché unique contrôlé à l'arrivée seulement, donc un refus au moment de noter l'arrivée ; pas de page pour l'habitant avant son arrivée ; une réalisation qui crée deux lignes de natures différentes.
- **Statut stocké** (`inhabitants.status`) : une lecture plus simple, mais un état de plus à tenir juste à chaque écriture d'entrée, et qui diverge du journal au premier oubli, comme le nombre stocké écarté par l'ADR 0015.
- **Table à part** pour les habitants prévus : hors de la page « À faire », de l'agenda et du champ « Réalise », à refaire pour elle seule.

## Conséquences
- Un habitant sans entrée a deux sens : **prévu** s'il a une arrivée ou naissance prévue, **ancien habitant** sinon. Toute lecture de la population lit aussi ces prévisions, en une requête pour tous les habitants d'un bac.
- Le nom affiché d'un habitant prévu compte dans l'unicité du bac : un conflit se voit dès la prévision.
- Renoncer à une prévision peut supprimer une ligne d'`inhabitants` : cette suppression n'est pas réservée au propriétaire, puisque la fiche n'a jamais eu d'entrée.
- Une arrivée partielle se réduit à baisser le nombre de la prévision : l'habitant existe déjà, le reste le désigne toujours.
- Le **matériel** prévu pourra suivre le même schéma, ou celui de la vision d'origine : à trancher avec sa feature.
