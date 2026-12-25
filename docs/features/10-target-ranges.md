# 10 — Plages cibles et limites d'alerte

> La [refonte de l'interface](19-interface-redesign.md) a changé la couleur de l'état « dans la cible », l'accueil et la bande de la mini-courbe. Cette page décrit ce qui est en place.

## Objectif
Savoir d'un coup d'œil si un bac va bien : pour chaque paramètre suivi, dire quelle zone on vise et à partir de quand il y a un problème, puis voir sur les tuiles, les graphes et l'accueil où en est la dernière valeur.

## User stories
- En tant qu'utilisateur, je veux indiquer pour chaque paramètre suivi d'un bac la zone que je vise (25–26 °C) et les limites au-delà desquelles il y a un problème (24 et 28 °C).
- En tant qu'utilisateur, je veux que les paramètres qui ne dépendent pas de mes espèces (nitrites, salinité…) aient déjà des valeurs proposées.
- En tant qu'utilisateur, je veux voir sur le tableau de bord quels paramètres sont à surveiller ou hors limites.
- En tant qu'utilisateur, je veux voir sur le graphe d'un paramètre la zone visée et les limites.
- En tant qu'utilisateur, je veux voir depuis l'accueil quels bacs ont un paramètre qui pose problème.
- En tant qu'utilisateur, je veux que mon assistant connaisse et règle ces plages.

## Règles métier

### Plage cible, limites d'alerte et état ([CONTEXT](../CONTEXT.md#mesures))
- Chaque mesure suivie a quatre bornes, toutes **facultatives** : la **plage cible** (min et max) et les **limites d'alerte** (min et max).
- Ordre : chaque paire de bornes renseignées respecte `alerte min ≤ cible min ≤ cible max ≤ alerte max`. L'égalité est permise (KH cible 8–8 ; limite d'alerte égale à la borne de la cible, sans zone « à surveiller » de ce côté).
- Chaque borne respecte les bornes de plausibilité et la précision maximale (`decimals`) du type, comme une valeur de relevé ([05](05-tracked-measures.md)), y compris pour un type retiré.
- L'**état** de la mesure suivie est calculé depuis sa **dernière valeur**, bornes comprises :
  - **hors limites** (`alert`) : en dessous de l'alerte min ou au-dessus de l'alerte max ;
  - **à surveiller** (`watch`) : sinon, en dessous de la cible min ou au-dessus de la cible max ;
  - **dans la cible** (`on_target`) : sinon.
- Une borne absente ne limite pas ce côté. Exemples : NO₂ avec seulement une alerte max de 0,1 → « dans la cible » ou « hors limites », jamais « à surveiller » ; température avec seulement une cible 25–26 → jamais « hors limites ».
- Pas d'état si aucune borne n'est renseignée ou si le type n'a jamais été mesuré sur le vivarium.
- L'ancienneté de la dernière valeur ne change pas l'état : une valeur périmée garde le sien, et son niveau (« à mesurer », « périmée ») s'affiche avec lui ([14](14-measure-schedule.md)).
- Pas d'historique des plages : seule la plage actuelle existe, et le graphe l'applique à toute la période affichée.

### Valeurs recommandées
- Le catalogue ([ADR 0005](../adr/0005-catalogue-types-de-mesure-fixe.md)) peut donner, pour un type et un type d'eau, des **valeurs recommandées** : seulement là où elles ne dépendent pas des espèces. La température, le pH, le GH, l'humidité et la chimie propre aux bacs récifaux (Ca, Mg, KH, PO₄, NO₃ en eau de mer) n'en ont pas : un profil `salt` ne distingue pas un bac récifal d'un bac de poissons seuls.

| Type | Type d'eau | Cible | Alerte |
|---|---|---|---|
| `no2` | douce, saumâtre | max 0 | max 0,1 mg/L |
| `nh3` | douce, saumâtre | max 0 | max 0,25 mg/L |
| `no3` | douce, saumâtre | max 25 | max 50 mg/L |
| `salinity` | mer | 34 – 35 ppt | 32 – 37 ppt |
| `specific_gravity` | mer | 1,025 – 1,026 | 1,022 – 1,028 |

- Elles sont **copiées** dans la mesure suivie, puis appartiennent à l'utilisateur : changer le catalogue ne modifie aucune plage enregistrée.
- Copie à la création du vivarium, pour ses mesures suivies par défaut, et à l'ajout d'une mesure suivie ([05](05-tracked-measures.md)).
- Changer le type d'eau d'un vivarium ne touche pas aux plages (comme TRK-15).
- La migration ne remplit pas les plages des vivariums existants : leurs tuiles ne changent pas de couleur sans un choix de l'utilisateur. Le bouton « Valeurs recommandées » du dialogue (voir plus bas) leur permet d'en profiter.

### Saisie des plages
- Sur la page des mesures suivies ([05](05-tracked-measures.md)), chaque ligne affiche ses plages en résumé (« cible 25–26 · alerte 24–28 °C », « cible ≤ 0 · alerte ≤ 0,1 mg/L », « Aucune plage ») et, dans son menu `⋯`, « Plages », qui ouvre un dialogue. Depuis la [14](14-measure-schedule.md#réglage-des-durées), l'entrée et le dialogue s'appellent « Plages et rythme » et le résumé indique aussi les durées.
- Le dialogue a quatre champs (cible min, cible max, alerte min, alerte max), avec l'unité du type. Un champ vide = pas de borne. La virgule décimale est acceptée, comme dans le relevé ([06](06-measures.md)).
- Si le type a des valeurs recommandées pour le type d'eau du vivarium, un bouton « Valeurs recommandées » remplit les quatre champs, sans enregistrer. Depuis la [14](14-measure-schedule.md#réglage-des-durées), il est à côté du titre du groupe « Plages » et non dans le pied du dialogue. Le serveur envoie ces valeurs avec la page : le formulaire n'a pas de copie du catalogue.
- Enregistrer remplace les quatre bornes de la mesure suivie, et ses deux durées, que le même dialogue règle depuis la [14](14-measure-schedule.md#réglage-des-durées). Les erreurs de validation (ordre, plausibilité, décimales) sont affichées sous le champ concerné.
- Le menu `⋯` de l'en-tête du graphe d'un type suivi a un lien « Plages » (« Plages et rythme » depuis la [14](14-measure-schedule.md#réglage-des-durées)) vers la page des mesures suivies (`?edit=<code>`), qui ouvre ce dialogue (sauf sur un vivarium archivé).
- Sur un vivarium **archivé**, les plages sont affichées mais pas modifiables, et leur modification est refusée par la route. Comme les autres modifications des mesures suivies ([05](05-tracked-measures.md)), la transaction relit le vivarium sous verrou partagé et revérifie qu'il n'est pas archivé.
- **Retirer** une mesure suivie qui a au moins une borne demande une confirmation qui précise que ses plages seront perdues ; la réajouter lui redonne les valeurs recommandées, ou aucune. Sans borne, le retrait reste immédiat, sauf si ses durées diffèrent de celles du catalogue ([14](14-measure-schedule.md)). Ce choix est fait dans le menu `⋯` de la mesure suivie, rendu seulement dans le navigateur : il n'est pas vérifiable sur la page rendue par le serveur et n'a pas de test fonctionnel.

### Tableau de bord ([07](07-charts.md))
- Une tuile dont la mesure suivie a un état affiche, sur sa propre ligne sous le nom du type, l'état : une icône et son libellé (« À surveiller »), de la couleur de l'état (gris dans la cible, orange, rouge). La carte elle-même reste neutre, sans bordure colorée. La couleur n'est jamais la seule information. Lisible en thème clair et sombre. Depuis la [14](14-measure-schedule.md#tableau-de-bord-07), la marque du niveau suit l'état sur cette ligne.
- Sans état, la tuile reste neutre et n'a pas cette ligne. La valeur est en haut à droite, au niveau du nom : les valeurs d'une même rangée restent alignées.
- La tuile écrit la **plage cible** : « cible 24 à 26 », « cible ≤ 25 » ou « cible ≥ 5 » si une seule borne est renseignée, « Sans plage cible » sinon, y compris quand la mesure suivie n'a que des limites d'alerte.
- La mini-courbe affiche la **bande grise** de la plage cible : elle aide à lire une courbe sans axe. Son échelle n'en dépend pas ; la bande est coupée au bord ([19](19-interface-redesign.md#tableau-de-bord-07-10-14)).
- Le nombre de requêtes reste constant (CHT-3) : l'état se calcule depuis la dernière valeur déjà lue.

### Graphe d'un type ([07](07-charts.md))
- La **plage cible** est une bande grise derrière la courbe. Une plage ouverte d'un côté (NO₂ ≤ 0) s'étend jusqu'au bord du graphe de ce côté.
- Les **limites d'alerte** sont des lignes pointillées, affichées seulement si elles tombent dans l'axe des valeurs. Une valeur hors limites dépassant forcément sa ligne, celle-ci apparaît alors d'elle-même.
- L'axe des valeurs couvre toujours, en plus des valeurs, les bornes renseignées de la plage cible, puis la règle d'échelle minimale du type s'applique ([07](07-charts.md)) : une variation de 0,1 °C dans une cible de 24–26 °C reste petite à l'écran. Les limites d'alerte n'élargissent pas l'axe.
- Sous la courbe, une légende rappelle les plages, chacune avec son échantillon : « Plage cible : 25–26 °C » (bande grise), « Limites d'alerte : 24 et 28 °C » (pointillés). Une limite hors de l'axe y reste nommée.
- Pour un type qui n'est plus suivi, il n'y a pas de plage : ni bande, ni ligne, ni lien « Plages » (« Plages et rythme » depuis la [14](14-measure-schedule.md)).
- Avec la dernière valeur, en tête des statistiques, une **pastille donne l'état de la dernière valeur**, quelle que soit la période affichée, comme sur la tuile (couleur, icône et libellé). Elle reste affichée sur une période sans mesure. Sans état (aucune borne, type qui n'est plus suivi), pas de pastille.
- Agrégé ou non, le graphe garde la bande et les lignes ; les points de la courbe ne sont pas colorés selon leur état.

### Accueil ([04](04-vivariums.md))
- La carte d'un vivarium en service écrit le nombre de mesures suivies de chaque **état problématique** : « 2 hors limites » en rouge, « 1 à surveiller » en orange, chacun avec une icône.
- Elle écrit « **Tout est dans la cible** » quand au moins une mesure suivie a un état, et que toutes celles qui en ont un sont dans la cible et non périmées ([14](14-measure-schedule.md#accueil-04)). Une mesure suivie sans état (aucune borne, ou aucune mesure) ne compte pas.
- Dans les autres cas, rien : aucune plage, aucune mesure, ou une valeur dans la cible mais périmée.
- Le nombre de requêtes de l'accueil est constant, quel que soit le nombre de vivariums et de mesures suivies : une seule requête lit la dernière valeur de chaque mesure suivie des vivariums affichés.
- Les vivariums archivés n'ont pas de bilan.

### Activité ([20](20-activity.md))
- Une valeur **à surveiller** ou **hors limites** prend la couleur de son état, avec son icône et un texte pour les lecteurs d'écran (« à surveiller : 7,2 »). Une valeur dans la cible ou sans état reste neutre : Activité ne se colore que là où il faut regarder.
- L'état est calculé avec la plage **actuelle** de la mesure suivie, appliquée à des mesures passées, comme la bande du graphe : modifier la plage change la couleur des anciennes valeurs. Une valeur d'un type qui n'est plus suivi n'a pas d'état.
- Les lignes de capteur suivent la même règle ([20](20-activity.md#mesures-de-capteur)). Le nombre de requêtes d'Activité ne dépend pas du nombre de valeurs affichées : les plages du vivarium sont lues une fois.

### Assistants ([08](08-mcp.md))
- `get_vivarium` renvoie, pour chaque mesure suivie, ses quatre bornes (`null` si absente) et son état (`on_target`, `watch`, `alert` ou `null`).
- `get_series` renvoie les quatre bornes de la mesure suivie (`null` pour un type qui n'est plus suivi).
- Nouvel outil **`set_target_range`**, droit `write` :
  - entrée : `vivariumId`, `type` (code), et au moins un de `targetMin`, `targetMax`, `alertMin`, `alertMax` ; depuis la [14](14-measure-schedule.md#assistants-08), au moins un de ces quatre champs ou de `measureEveryDays` et `staleAfterDays` ;
  - un champ absent laisse la borne inchangée ; `null` l'efface ; un nombre la remplace ;
  - mêmes règles que le dialogue, appliquées aux bornes qui résultent de la modification (ordre, plausibilité, décimales) ; type suivi seulement ; refus sur un vivarium archivé ;
  - résultat : la mesure suivie avec ses quatre bornes et son état, et depuis la [14](14-measure-schedule.md#assistants-08) ses durées, son échéance et son niveau.
- Effacer une borne ne supprime aucune donnée : un assistant ne supprime toujours rien.
- Le droit `write` couvre désormais aussi le réglage des plages : le glossaire est mis à jour ; les libellés « Lecture et saisie » / « Read and write » restent inchangés.

## Données
- `tracked_measures` : colonnes `target_min`, `target_max`, `alert_min`, `alert_max` ([data-model](../data-model.md#tracked_measures)) ; vivariums (relu sous verrou partagé pour revérifier `archived_at`).
- Catalogue : champ `recommended` par type d'eau (dans le code, pas en base).
- En lecture : `measures` (dernière valeur), `measure_types`.

## Routes et pages
| Méthode | Route | Action | Page |
|---|---|---|---|
| PUT | `/vivariums/:id/tracked-measures/:trackedMeasureId` | `tracked_measures.update` | — (retour à la page des mesures suivies) |

Pages modifiées : `tracked_measures/index` (résumé, dialogue, confirmation du retrait), `vivariums/show` (tuiles), `charts/show` (bande, lignes, phrase, lien), `vivariums/index` (bilan des cartes).

## Critères d'acceptation

### Plages et validation
- **TGT-1** Enregistrer des plages sur une mesure suivie les conserve ; un champ vide enregistre une borne absente.
- **TGT-2** Des bornes qui ne respectent pas l'ordre (cible min > cible max, alerte max < cible max, alerte min > alerte max sans cible…) sont refusées avec un message sur le champ concerné, et rien n'est modifié ; des bornes égales sont acceptées. La base refuse aussi un ordre invalide (contraintes `CHECK`).
- **TGT-3** Une borne hors des bornes de plausibilité ou avec plus de décimales que le type n'en permet est refusée ; `0,10` est accepté pour un type à une décimale.
- **TGT-4** Modifier les plages d'une mesure suivie d'un vivarium archivé est refusé, y compris pendant l'archivage (comme TRK-14), et rien n'est modifié.
- **TGT-5** La route répond 404 pour le vivarium d'un autre utilisateur, et pour une mesure suivie qui n'appartient pas au vivarium de l'URL.

### État
- **TGT-6** Avec cible 25–26 et alertes 24 et 28 : 25 et 26 sont « dans la cible », 24 et 26,5 « à surveiller », 23,9 et 28,1 « hors limites ».
- **TGT-7** Avec seulement une alerte max de 0,1 : 0 est « dans la cible » et 0,2 « hors limites ». Avec seulement une cible 25–26 : 30 est « à surveiller ». Sans borne, ou sans aucune mesure, la mesure suivie n'a pas d'état.

### Valeurs recommandées
- **TGT-8** Un aquarium d'eau douce créé a, sur NO₂ et NO₃, les valeurs recommandées du catalogue, et aucune plage sur la température, le pH, le GH ni le KH. Un aquarium d'eau de mer a celles de la salinité ; un terrarium n'en a aucune.
- **TGT-9** Ajouter NH₃ à un aquarium d'eau douce lui donne ses valeurs recommandées ; ajouter la densité à un aquarium d'eau de mer aussi.
- **TGT-10** Changer une valeur recommandée dans le catalogue ne modifie pas les plages déjà enregistrées ; changer le type d'eau d'un vivarium non plus.
- **TGT-11** La page des mesures suivies, rendue par le serveur (SSR), envoie les valeurs recommandées des types qui en ont pour le type d'eau du vivarium, et aucune pour les autres.

### Mesures suivies
- **TGT-12** Retirer une mesure suivie qui a des plages puis la réajouter lui redonne ses valeurs recommandées (ou aucune plage), pas les anciennes.

### Affichage
- **TGT-13** Le tableau de bord, rendu par le serveur (SSR), donne à chaque tuile l'état de sa mesure suivie, et aucun à une tuile sans borne ; le nombre de requêtes reste le même avec 2 et 15 mesures suivies.
- **TGT-14** Le graphe d'un type suivi reçoit les quatre bornes de la mesure suivie ; celui d'un type qui n'est plus suivi n'en reçoit aucune.
- **TGT-15** L'accueil, rendu par le serveur (SSR), donne à chaque vivarium le nombre de mesures suivies « hors limites » et « à surveiller » ; un vivarium dont tout est dans la cible ou sans état a zéro pour les deux. Le nombre de requêtes de l'accueil est le même avec 1 et 10 vivariums.
- **TGT-19** *Remplacé par [ACT-13](20-activity.md#critères-dacceptation).* L'historique, rendu par le serveur (SSR), donne à chaque valeur son état selon la plage actuelle (`alert`, `watch`, `on_target`), et aucun à une valeur d'un type sans borne ou qui n'est plus suivi ; après modification de la plage, l'état des anciennes valeurs suit la nouvelle plage.
- **TGT-20** La page du graphe d'un type suivi, rendue par le serveur (SSR), affiche l'état de la dernière valeur, y compris sur une période qui ne la contient pas ; elle n'en affiche aucun pour un type sans borne ou qui n'est plus suivi.

### Assistants
- **TGT-16** `get_vivarium` renvoie les bornes et l'état de chaque mesure suivie ; `get_series` les bornes de la mesure suivie.
- **TGT-17** `set_target_range` avec seulement `alertMax` change cette borne et laisse les trois autres ; avec `targetMin: null`, il efface cette borne. Un ordre invalide, une borne hors plausibilité, un type non suivi ou un vivarium archivé sont refusés avec un message dans la langue de l'utilisateur, et rien n'est modifié.
- **TGT-18** Avec le droit `read` seul, `set_target_range` n'est pas listé et son appel est refusé sans rien modifier ; sur le vivarium d'un autre utilisateur, il renvoie « bac introuvable ».
