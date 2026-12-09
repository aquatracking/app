# 0013 — Routine : entrées liées par un lien explicite, récurrence en colonnes structurées

- **Statut** : acceptée (2026-12)

## Contexte
Une **tâche récurrente** ([15](../features/15-routine.md)) est une action à refaire sur un bac : « changer 15 L chaque dimanche », « entretenir la pompe le premier samedi du mois ». Son échéance dépend de la dernière fois qu'elle a été faite, et la faire, c'est saisir une entrée du journal ([13](../features/13-log.md)).

Deux questions sont difficiles à défaire, parce qu'elles fixent le schéma et le sens des entrées déjà saisies :

1. **Quelle entrée fait une tâche.** La vision prévoyait une correspondance implicite : la dernière entrée de même catégorie et, pour un entretien, de même tâche. Or la tâche d'un entretien et le nom d'un produit sont du texte libre, sans référentiel : « Rinçage préfiltre » et « Rinçage du préfiltre » sont deux textes, et un bac peut avoir deux tâches récurrentes de même catégorie.
2. **Comment décrire la récurrence.** Un rythme en jours, comme celui des mesures suivies ([14](../features/14-measure-schedule.md)), ne dit pas « chaque dimanche » ni « le premier samedi du mois », qui sont les rythmes réels d'un entretien.

## Décision
- **Lien explicite.** `log_entries.recurring_task_id` désigne la tâche récurrente qu'une entrée réalise. Seule une entrée liée fait avancer une tâche ; le texte ne sert qu'à **présélectionner** la tâche dans le formulaire, jamais à lier en silence.
- La base garantit qu'une entrée liée est du même vivarium et de la même catégorie que sa tâche : clé étrangère composée (`recurring_task_id`, `vivarium_id`, `category`) vers une contrainte unique (`id`, `vivarium_id`, `category`) de `recurring_tasks`, avec `on delete set null (recurring_task_id)` (PostgreSQL 15 et plus). Supprimer une tâche garde ses entrées, sans lien. La catégorie d'une tâche récurrente ne se change pas ; changer celle d'une entrée liée retire le lien.
- **Récurrence en colonnes structurées** : `frequency` (`day`, `week`, `month`), `interval`, `weekdays` (`smallint[]`), `month_day`, `month_week`, une date de **début** sur laquelle les dates s'alignent, et une date de **fin** facultative. Des contraintes `CHECK` n'acceptent que les formes prévues : tous les N jours ; toutes les N semaines, certains jours ; tous les N mois, un jour du mois ou un rang de jour de semaine. Les dates sont calculées par l'application avec Luxon.
- L'échéance est **calculée**, jamais stockée : depuis la dernière entrée liée et la récurrence. Supprimer ou déplacer une entrée liée change l'échéance, comme une mesure change celle d'une mesure suivie.

## Alternatives écartées
- **Correspondance implicite** (catégorie et texte) : rien à stocker, mais une faute de frappe, un renommage ou deux tâches de même catégorie cassent le lien sans que rien ne le signale.
- **Catalogue des tâches** (entité « tâche » par bac ou par utilisateur, désignée par les entrées et les routines à la place du texte libre) : le plus précis, mais il migre le journal qui vient d'être livré et alourdit la saisie d'une action ponctuelle. Reste possible plus tard, avec le matériel ou la bibliothèque de produits de la feuille de route.
- **Lien porté par la tâche** (`last_done_at` mis à jour quand on la fait) : un état de plus, qui ne revient pas quand on supprime l'entrée.
- **Chaîne RRULE** (RFC 5545) avec la bibliothèque `rrule` : standard et plus expressive, mais une dépendance de plus, et la base ne peut plus vérifier qu'une récurrence est valide.

## Conséquences
- Une entrée saisie hors de la tâche, sans la lier, ne la fait pas avancer : le formulaire d'entrée propose le lien, présélectionné quand la correspondance est sûre.
- Les entrées prévues ([15](../features/15-routine.md)) n'ont pas besoin de lien : réalisées, depuis la page « À faire » ou en les choisissant dans le formulaire du journal, elles disparaissent et l'entrée ne garde pas trace d'avoir été prévue.
- Une forme de récurrence nouvelle (annuelle, avec heure) demande une migration des contraintes, et non un simple texte : c'est voulu.
- Les colonnes du modèle d'entrée (volume, produit, dose et unité, tâche, commentaire) et leurs contraintes sont dans trois tables : `log_entries`, `recurring_tasks` et `planned_entries`. Une catégorie nouvelle ou un champ nouveau les modifie toutes les trois dans la même migration ; un oubli laisserait une tâche ou une prévision qu'aucune entrée ne peut réaliser.
- Le matériel pourra ajouter sa référence à une tâche récurrente comme une colonne de plus, sans changer le lien.
