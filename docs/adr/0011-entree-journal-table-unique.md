# 0011 — Entrées du journal : une table, des colonnes typées par catégorie

- **Statut** : acceptée (2026-12)

## Contexte
Une entrée du journal a une catégorie tirée d'une liste fixe et des champs propres à cette catégorie : volume d'un changement d'eau, produit et dose d'un ajout. Les features prévues s'appuieront sur ces champs : la population calcule le nombre d'individus d'un habitant à partir des entrées qui le désignent, le matériel rattache ses entretiens, la routine cherche la dernière entrée d'une catégorie, les graphes placent des repères. Il faut donc pouvoir filtrer, agréger et désigner d'autres lignes depuis une entrée.

## Décision
- Une seule table **`log_entries`** : colonnes communes (vivarium, catégorie, instant, auteur, commentaire) et une **colonne typée et nullable par champ propre** (`volume_liters`, `product_name`, `dose`, `task`…).
- Des contraintes `CHECK`, une par colonne propre, interdisent chaque colonne aux autres catégories que les siennes et l'imposent quand le champ est requis, comme la contrainte de profil des `vivariums` ([ADR 0004](0004-vivarium-entite-generique.md)). D'autres bornent les valeurs (volume et dose positifs, commentaire, nom de produit et tâche non vides).
- La catégorie est une colonne `text` avec `CHECK`, et la liste des catégories est définie dans le code. Ajouter une catégorie demande une migration qui modifie les contraintes.
- Les features suivantes ajoutent leurs références comme colonnes nullables avec clé étrangère (`inhabitant_id`, `equipment_id`).

## Alternatives écartées
- **Colonne `details jsonb`** validée par l'application : souple, mais sans intégrité en base, sans clé étrangère vers un habitant ou un matériel, et les agrégations SQL passent par des extractions de chemins.
- **Une table par catégorie** (sous-types) : une jointure par catégorie pour lister le journal, et la complexité que l'[ADR 0004](0004-vivarium-entite-generique.md) a écartée pour les vivariums.

## Conséquences
- La table s'élargit à chaque catégorie qui a des champs propres. Les colonnes restent peu nombreuses : cinq colonnes propres pour six catégories, dont deux partagent le volume et deux n'ont que le commentaire.
- La base garantit qu'une entrée n'a que les champs de sa catégorie, et tous ceux qu'elle exige. Ce qui dépend d'une autre table (pas de changement d'eau sur un terrarium) reste un contrôle applicatif.
- Une catégorie ne suffit pas à désigner une tâche récurrente : « rincer le préfiltre » et « nettoyer les vitres » sont deux entretiens. La routine ne s'appuie pas sur la colonne `task`, du texte libre : une entrée désigne la tâche récurrente qu'elle réalise par une clé étrangère ([ADR 0013](0013-routine-lien-explicite-recurrence-structuree.md)).
- Chaque nouvelle catégorie touche la migration, le validateur, le transformer et les deux langues, et, depuis la routine, les colonnes du modèle de `recurring_tasks` et `planned_entries` ([ADR 0013](0013-routine-lien-explicite-recurrence-structuree.md)).
