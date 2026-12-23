# 0018 — La note d'un relevé n'est pas une entrée du journal

- **Statut** : acceptée (2026-12). Remplace la piste laissée ouverte par les ADR [0006](0006-releve-sans-entite.md) et [0012](0012-journal-distinct-des-mesures.md).

## Contexte
On veut noter un relevé : « lecture instable », « mesure tardive ». Les ADR 0006 et 0012 prévoyaient, si le besoin se confirmait, une entrée du journal au même instant que le relevé.

En écrivant la spec ([20](../features/20-activity.md#note-dun-relevé)), deux règles ont été décidées : la note ne se voit **que dans son relevé**, jamais au journal, et elle **disparaît avec lui**. Elle ne décrit pas ce qui a été fait au bac mais la qualité d'une lecture.

## Décision
- La note est rangée dans une table à part, **`reading_notes`** : un vivarium, un instant, un texte. Une seule note par vivarium et par instant.
- Le relevé reste **sans entité** : il est toujours identifié par son vivarium et son instant, ses mesures ne changent pas, et un relevé sans note n'a aucune ligne ici.
- `ReadingService` est seul à écrire cette table, dans la transaction qui crée, déplace ou supprime les mesures du relevé. Aucune note n'existe sans au moins une mesure manuelle au même instant. Les écritures de relevés d'un même vivarium passent l'une après l'autre (verrou de sa ligne en écriture), pour que deux relevés réunis au même moment gardent leurs deux notes.

## Alternatives écartées
- **Entrée du journal de catégorie `note` au même instant** (la piste) : chaque lecture du journal (page, outils des assistants, plus ancienne entrée, repères des graphes) devrait l'exclure, et il faudrait une colonne pour la distinguer d'une note écrite par hasard à la même minute, qu'il ne faut ni absorber ni supprimer.
- **Colonne `note` sur `measures`** : le texte serait répété sur chaque mesure du relevé, ou posé sur une seule, qui peut être vidée.
- **Table `readings` avec une clé étrangère depuis `measures`** : la base garantirait le lien, mais toutes les écritures et l'index unique partagé avec les capteurs ([ADR 0010](0010-mesures-capteur-minute.md)) seraient à revoir pour un texte facultatif.

## Conséquences
- La base ne garantit pas qu'une note a un relevé : aucune clé étrangère n'est possible vers un groupe de mesures. C'est une règle du service, vérifiée par les tests.
- La note pourra être montrée sur un graphe, au point de son relevé ([vision](../vision.md#vie-du-bac)) : elle resterait lue avec sa mesure, sans entrer au journal.
- Le journal ne contient que ce qui a été fait au bac ou lui est arrivé. Une remarque sans mesure reste une entrée de catégorie `note`.
- D'autres attributs communs à tout un relevé, s'il en vient, rouvriraient la question d'une entité relevé.
