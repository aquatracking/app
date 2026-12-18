# 0015 — Population : nombre calculé depuis le journal, une catégorie « habitants »

- **Statut** : acceptée (2026-12), amendée par l'[ADR 0016](0016-habitant-prevu-fiche-des-la-prevision.md) : un habitant sans entrée est **prévu** quand une arrivée ou naissance prévue le désigne

## Contexte
La population ([17](../features/17-population.md)) dit qui vit dans un bac et combien. Le nombre d'individus change par des faits datés (une arrivée, une naissance, une mort, un retrait) et se constate de temps en temps par un comptage. Le journal ([13](../features/13-log.md)) note déjà les faits datés d'un bac, dans une table à colonnes typées par catégorie ([ADR 0011](0011-entree-journal-table-unique.md)).

Trois choix fixent le schéma et le sens des entrées saisies, et sont difficiles à défaire :

1. **Où vit le nombre** : stocké sur l'habitant, ou déduit des entrées.
2. **Comment les mouvements entrent dans le journal** : une catégorie par mouvement, ou une seule.
3. **Ce qu'on fait d'un nombre incohérent** (une mort de 7 sur 5 néons).

## Décision
- **Nombre calculé à la lecture, jamais stocké.** Il se déduit des entrées de l'habitant, dans l'ordre de leur instant puis de leur identifiant : un comptage remplace le nombre, une arrivée ou une naissance l'ajoute, une mort ou un retrait le retire. Supprimer, déplacer ou corriger une entrée change le nombre, comme une entrée liée change l'échéance d'une tâche récurrente ([ADR 0013](0013-routine-lien-explicite-recurrence-structuree.md)).
- **Une seule catégorie « habitants »** (`inhabitants`), avec trois colonnes typées dans `log_entries` : `inhabitant_id`, `movement` (`arrival`, `birth`, `death`, `removal`, `census`) et `quantity`. Une entrée désigne un seul habitant. La clé étrangère composée (`inhabitant_id`, `vivarium_id`) garantit que l'habitant est du bac de l'entrée.
- **Nombre jamais négatif.** Une écriture qui rendrait négatif le nombre après l'une des entrées de l'habitant est refusée. Le contrôle est applicatif, sous verrou de la ligne de l'habitant : il porte sur une suite de lignes, qu'une contrainte `CHECK` ne voit pas.
- **Un habitant ne se supprime pas tant qu'on le désigne.** Les clés étrangères de `log_entries`, `recurring_tasks` et `planned_entries` vers `inhabitants` sont `on delete no action` : la base refuse de supprimer un habitant désigné, et laisse passer la suppression en cascade d'un vivarium, qui emporte dans la même instruction l'habitant et ce qui le désigne. Un habitant parti n'est pas supprimé : c'est un ancien habitant, à 0.

## Alternatives écartées
- **Nombre stocké sur l'habitant**, mis à jour à chaque entrée : une lecture plus simple, mais un état de plus à tenir juste quand une entrée est corrigée, antidatée ou supprimée, et qui diverge du journal au premier oubli.
- **Une catégorie par mouvement** (arrivée, naissance, mort, retrait, comptage) : chacune filtrable dans le journal, mais la liste des catégories passe de six à onze dans le formulaire et le filtre, pour cinq catégories qui partagent les mêmes champs.
- **Entrée de population à plusieurs lignes** (une arrivée de 10 néons et 5 corydoras) : plus proche d'un arrivage réel, mais une table de lignes sous l'entrée, hors du modèle de l'ADR 0011, et un lien vers l'habitant qui n'est plus une colonne.
- **Ramener à zéro** un nombre qui deviendrait négatif : plus souple, mais le nombre ne serait plus la somme des entrées, et rien ne signalerait l'erreur de saisie.
- **Suppression en cascade** d'un habitant avec ses entrées : pratique pour un habitant créé par erreur, mais elle efface des faits du journal, y compris ceux d'autres auteurs.

## Conséquences
- Lire le nombre de chaque habitant d'un bac demande ses entrées « habitants » : une requête par page, agrégée par la base, jamais une par habitant. Une entrée « habitants » ne change pas l'historique des relevés.
- Toute écriture d'une entrée « habitants » relit les entrées de l'habitant sous verrou pour vérifier le nombre. Le volume reste faible : quelques entrées par habitant et par mois.
- Une entrée « habitants » ne change ni de catégorie ni d'habitant : son sens dépend de l'habitant qu'elle compte.
- Les colonnes `inhabitant_id`, `movement` et `quantity` sont aussi dans `recurring_tasks` et `planned_entries`, comme toute colonne du modèle d'entrée (ADR 0013), facultatives.
- La catégorie « habitants » est la première dont un champ désigne une autre table : le matériel suivra le même schéma (`equipment_id`).
