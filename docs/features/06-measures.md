# 06 — Mesures : relevé, historique, correction

> L'historique des relevés est réuni au journal dans « [Activité](20-activity.md) », qui ajoute la note de relevé. La [refonte de l'interface](19-interface-redesign.md) change encore « Ajouter » : cette page décrit ce qui est en place tant que l'étape concernée n'est pas livrée.

## Objectif
Saisir en quelques secondes les valeurs d'un test et corriger une erreur de saisie. Les relevés passés se retrouvent dans Activité ([20](20-activity.md)).

## User stories
- En tant qu'utilisateur, devant mon bac avec mon téléphone, je veux saisir d'un coup les résultats de mes tests.
- En tant qu'utilisateur, je veux saisir un relevé fait plus tôt (ce matin, la semaine dernière).
- En tant qu'utilisateur, je veux consulter mes relevés passés, filtrés par paramètre ([20](20-activity.md)).
- En tant qu'utilisateur, je veux compléter un relevé (un test fait un peu plus tard), corriger une valeur saisie par erreur ou supprimer un relevé.

## Règles métier

### Relevé ([ADR 0006](../adr/0006-releve-sans-entite.md))
- Accessible depuis le tableau de bord du vivarium et depuis la page du graphe d'un type ([07](07-charts.md)) et depuis Activité ([20](20-activity.md#ajouter)), par l'action « Ajouter », commune au relevé et au journal et ouverte sur « Relevé » ([13](13-log.md#fenêtre--ajouter-)), toujours visible (action principale de l'en-tête sur desktop, bouton flottant sur mobile), sauf sur un vivarium archivé. S'ouvre dans une fenêtre sur desktop et dans un panneau qui monte du bas de l'écran sur mobile, avec les mêmes champs sur les deux pages.
- Champs : date et heure (défaut maintenant), saisies et affichées dans le **fuseau de l'utilisateur** ([CONTEXT](../CONTEXT.md)), puis un champ numérique par **mesure suivie**, dans l'ordre des mesures suivies, avec l'unité affichée et au plus le nombre de décimales du type ([05](05-tracked-measures.md), sens de `decimals`), puis un champ « Note » facultatif ([20](20-activity.md#note-dun-relevé)).
- Les champs vides sont ignorés. Il faut au moins une valeur.
- Un nouveau relevé ne peut contenir que des types **suivis** par le vivarium (la modification accepte en plus les types déjà présents dans le groupe, voir plus bas).
- Chaque valeur doit être dans les bornes de plausibilité du type ([05](05-tracked-measures.md)). La virgule et le point sont acceptés comme séparateur décimal. Les zéros finaux ne comptent pas comme décimales (`25,30` vaut 25,3).
- La date ne peut pas être dans le futur (tolérance 5 minutes) ni antérieure à la mise en service du vivarium. La comparaison avec la mise en service se fait sur la **date locale** du relevé, dans le fuseau de l'utilisateur.
- **Changement d'heure** : l'heure saisie est convertie en instant avec les règles du fuseau à cette date (un relevé de janvier et un de juillet à « 18:00 » à Paris donnent 17:00 et 16:00 UTC).
  - Heure **inexistante** (passage à l'heure d'été, ex. 02:30 le dernier dimanche de mars à Paris) : refusée avec un message qui l'explique.
  - Heure **ambiguë** (passage à l'heure d'hiver, ex. 02:30 qui existe deux fois fin octobre) : la première occurrence (heure d'été) est retenue.
- L'instant est **tronqué à la minute** (secondes et millisecondes à zéro), y compris pour la valeur par défaut « maintenant ». Saisir la même date et la même heure qu'un relevé existant revient donc à le rejoindre. Les mesures de capteur sont elles aussi tronquées à la minute ([ADR 0010](../adr/0010-mesures-capteur-minute.md)).
- Chaque valeur crée une `Measure` (`source = manual`), toutes avec le même `measured_at`. L'ensemble est enregistré dans une transaction.
- **Mesure de capteur à la même minute** : un relevé qui tombe sur une minute où un capteur a envoyé un des types saisis remplace la mesure du capteur, sans conflit ([12](12-sensors.md#relevés-manuels-et-mesures-de-capteur-adr-0010)). Les règles d'unicité ci-dessous ne portent que sur les mesures manuelles.
- **Unicité** : un vivarium ne peut pas avoir deux mesures du même type au même instant (contrainte unique en base). Si un nouveau relevé tombe sur une minute qui contient déjà une valeur d'un des types saisis, il est refusé en entier, avec un message qui propose de modifier le relevé existant. Cela empêche aussi les doublons par double envoi du formulaire : quand deux envois simultanés passent la vérification en même temps, la contrainte unique refuse le second, présenté comme le même conflit et jamais comme une erreur serveur.
- Après enregistrement : retour au tableau de bord, mis à jour, avec un message « Relevé enregistré (n mesures) », y compris quand le relevé a été ouvert depuis la page du graphe. Ouvert depuis la page « À faire » d'un vivarium ou l'agenda global, il revient sur cette page ([15](15-routine.md#ajouts-à-la-feature-06)) ; depuis Activité, sur Activité ([20](20-activity.md#ajouter)).
- Impossible sur un vivarium archivé.
- Si le vivarium ne suit aucun type, le formulaire n'a aucun champ de valeur : il invite à ajouter des mesures suivies ([05](05-tracked-measures.md)), avec un lien vers leur page.

### Historique
Les relevés passés sont dans la page Activité ([20](20-activity.md)), avec les entrées du journal : onglet, filtre par paramètre, pagination par jours, « Voir le graphe », état des valeurs. Ce qui reste de la règle d'origine :
- Un relevé est le groupe des mesures **manuelles** de même `measured_at`.
- Valeurs affichées telles que saisies, sans zéros forcés, et formatées selon la langue (`7,25` / `7.25`).
- Après la modification ou la suppression d'un relevé, retour sur Activité avec le même onglet, le même filtre et la même date ([20](20-activity.md#ajouter)).

### Modifier un relevé
- Chaque relevé d'Activité a une action « Modifier », dans son menu `⋯` avec « Supprimer le relevé », y compris quand la page est filtrée sur un paramètre ([20](20-activity.md#relevé)). Le relevé s'ouvre dans une fenêtre sur desktop, dans un panneau qui monte du bas de l'écran sur mobile. C'est le **seul** moyen de corriger des mesures : il n'y a pas d'édition mesure par mesure.
- Il ouvre le **même formulaire que le relevé**, prérempli avec la date et l'heure du groupe et ses valeurs. Champs proposés : les mesures suivies, plus les types présents dans le groupe même s'ils ne sont plus suivis.
- À l'enregistrement, dans une transaction :
  - valeur modifiée → mise à jour ;
  - champ rempli qui était vide → nouvelle mesure, c'est ainsi qu'on **complète** un relevé ;
  - champ vidé → la mesure est supprimée ;
  - date ou heure modifiée → toutes les mesures du groupe sont déplacées.
- Mêmes règles qu'à la création : au moins une valeur, bornes, décimales, dates, troncature à la minute, unicité. Déplacer un relevé vers une minute qui contient déjà un des mêmes types est refusé ; vers une minute qui ne contient que d'autres types, les deux relevés n'en forment plus qu'un.
- **Changement d'heure** : si la date et l'heure envoyées sont celles qu'affiche le relevé dans le fuseau de l'utilisateur, l'instant enregistré est conservé. Un relevé situé dans la seconde occurrence d'une heure répétée (passage à l'heure d'hiver, par exemple `2027-10-31T01:30Z`, affiché « 02:30 » à Paris) ne recule donc pas à la première occurrence quand on l'enregistre sans changer sa date. Une date ou une heure modifiée suit la règle de la création.
- Si le relevé n'existe plus au moment d'enregistrer (supprimé ou déplacé entre-temps, par exemple depuis un autre onglet), l'enregistrement répond 404 et ne recrée aucune mesure.
- Pour tout supprimer, on utilise « Supprimer le relevé » et non un formulaire vide.

### Supprimer un relevé
- Depuis Activité : supprime toutes les mesures du groupe (même vivarium, même `measured_at`) et sa note, avec une confirmation qui indique le nombre de mesures ([20](20-activity.md#note-dun-relevé)). Filtrée sur un paramètre, la page montre le relevé entier : la suppression n'enlève rien de caché.

### Vivarium archivé
- Création, modification et suppression de relevés sont refusées.
- Y compris pour une requête envoyée au moment de l'archivage : la transaction du relevé verrouille le bac en lecture et revérifie qu'il n'est pas archivé. L'archivage attend la fin des transactions en cours ; un relevé qui a attendu l'archivage est refusé, avec la même notification.

### Ajouts à la feature 04
La 04 a été livrée avant la table `measures`. La 06 y ajoute :
- la **date du dernier relevé** sur les cartes de l'accueil et des archivés (une seule requête pour tous les vivariums de la liste, pas de N+1), mesures manuelles seulement ([12](12-sensors.md)) ;
- la règle de modification de la mise en service ([04](04-vivariums.md)) : la nouvelle date `started_on` ne peut pas être postérieure à la date locale (fuseau de l'utilisateur) de la plus ancienne mesure (relevé ou capteur, [12](12-sensors.md)) du vivarium ; le message indique cette date (critère VIV-12, reporté ici). La [13](13-log.md#ajouts-à-la-feature-04) étend la règle à la plus ancienne entrée du journal. La règle ne s'applique que si `started_on` change : une modification qui garde la date enregistrée est acceptée.

## Données
`measures` (création, lecture, modification et suppression par relevé), `reading_notes` ([20](20-activity.md#note-dun-relevé)), `tracked_measures` et `measure_types` (lecture), `vivariums` (lecture : `started_on`, `archived_at`, relu sous verrou partagé dans la transaction d'un relevé ; validation de la modification de `started_on`).

## Routes et pages
| Méthode | Route | Action | Page |
|---|---|---|---|
| POST | `/vivariums/:id/readings` | `measures.storeReading` | — (fenêtre sur `vivariums/show`, `charts/show` et `activity/index`) |
| GET | `/vivariums/:id/readings/:measuredAt/edit` | `measures.editReading` | — (fenêtre sur `activity/index`) |
| PUT | `/vivariums/:id/readings/:measuredAt` | `measures.updateReading` | — |
| DELETE | `/vivariums/:id/readings/:measuredAt` | `measures.destroyReading` | — |

`:measuredAt` est l'instant du relevé en ISO 8601 UTC (`2026-11-26T17:42:00Z`), accepté aussi avec les « : » encodés (`%3A`), comme le client construit l'URL. Un relevé qui n'existe pas (aucune mesure **manuelle** à cet instant sur ce vivarium, les mesures de capteur ne formant pas un relevé, [12](12-sensors.md)) répond 404. L'ancienne adresse `/vivariums/:id/measures` redirige vers Activité ([20](20-activity.md#anciennes-adresses)).

## Critères d'acceptation
- **MEA-1** Un relevé avec trois valeurs remplies sur cinq champs crée exactement trois mesures avec le même `measured_at`, en une seule transaction : une erreur sur l'une des mesures n'en laisse aucune.
- **MEA-2** Un relevé sans aucune valeur est refusé.
- **MEA-3** Une valeur hors bornes de plausibilité (ex. pH 15) est refusée avec un message sur le champ, et aucune mesure du relevé n'est créée.
- **MEA-4** `7,5` et `7.5` sont acceptés et enregistrés comme 7,5.
- **MEA-5** Une date dans le futur (au-delà de 5 minutes) ou antérieure à la mise en service est refusée.
- **MEA-6** Un relevé sur un vivarium archivé est refusé.
- **MEA-7** Un nouveau relevé ne peut contenir que des types suivis par le vivarium ; la modification accepte en plus les types déjà présents dans le groupe.
- **MEA-8** *Remplacé par [ACT-1, 10](20-activity.md#critères-dacceptation).*
- **MEA-9** *Remplacé par [ACT-6](20-activity.md#critères-dacceptation).*
- **MEA-10** Modifier un relevé met à jour les valeurs changées, crée les valeurs ajoutées, supprime les valeurs vidées et déplace toutes les mesures si la date change, en une seule transaction ; une valeur hors bornes annule tout.
- **MEA-11** Supprimer un relevé supprime toutes les mesures manuelles de ce vivarium à ce `measured_at`, et seulement celles-là : les mesures de capteur de la même minute restent ([12](12-sensors.md)).
- **MEA-12** Toutes les routes répondent 404 pour le vivarium d'un autre utilisateur, ou pour un relevé qui n'existe pas sur le vivarium de l'URL.
- **MEA-13** Pour un utilisateur en `Europe/Paris`, un relevé saisi le 15 janvier à 18:00 est enregistré à 17:00 UTC, et un relevé saisi le 15 juillet à 18:00 à 16:00 UTC ; les deux s'affichent à 18:00.
- **MEA-14** Une heure inexistante dans le fuseau de l'utilisateur (ex. 2027-03-28 02:30 à Paris) est refusée ; une heure ambiguë (2027-10-31 02:30 à Paris) est enregistrée à 00:30 UTC.
- **MEA-15** La même mesure s'affiche à des heures locales différentes pour deux utilisateurs de fuseaux différents ; l'instant stocké ne change pas.
- **MEA-16** Une valeur avec plus de décimales que permis par le type (ex. température `25,35`) est refusée ; `10` saisi en nitrates s'affiche « 10 » et non « 10,0 ». L'affichage est vérifié sur la page rendue par le serveur (SSR).
- **MEA-17** Un relevé saisi à 18:42:37 est enregistré à 18:42:00 ; un second relevé saisi à « 18:42 » le même jour avec d'autres types rejoint le même groupe.
- **MEA-18** Un nouveau relevé qui contient un type déjà mesuré à la même minute est refusé en entier, sans créer aucune mesure. Deux envois simultanés du même relevé créent ses mesures une seule fois : le second est refusé avec le message de conflit sur la date, pas par une erreur 500.
- **MEA-19** Déplacer un relevé vers une minute qui contient déjà un des mêmes types est refusé ; vers une minute qui ne contient que d'autres types, les deux groupes fusionnent.
- **MEA-20** Il n'existe aucune route pour modifier ou supprimer une mesure manuelle seule. Seule une mesure de capteur se supprime seule ([12](12-sensors.md#supprimer-une-mesure-de-capteur)).
- **MEA-21** ([VIV-12](04-vivariums.md)) Déplacer la mise en service d'un vivarium après la date locale de sa plus ancienne mesure est refusé ; à cette date ou avant, c'est accepté ; une modification qui garde la date enregistrée est acceptée même si elle est postérieure. Les cartes de l'accueil affichent la date du dernier relevé.
- **MEA-22** ([VIV-13](04-vivariums.md)) Supprimer un utilisateur depuis l'administration supprime les mesures de ses vivariums.
- **MEA-23** ([TRK-3](05-tracked-measures.md)) Les bornes et les décimales d'un type marqué `retired` valident toujours la modification d'un relevé qui le contient.
- **MEA-24** ([05](05-tracked-measures.md)) Sur un vivarium qui ne suit aucun type, le relevé invite à ajouter des mesures suivies.
- **MEA-25** Enregistrer la modification d'un relevé supprimé ou déplacé entre-temps répond 404 et ne crée aucune mesure.
- **MEA-26** *Remplacé par [ACT-14](20-activity.md#critères-dacceptation).*
- **MEA-27** Les routes d'un relevé acceptent l'instant avec les « : » encodés (`%3A`).
- **MEA-28** *Retiré : « Modifier » et « Supprimer le relevé » restent dans le menu d'un relevé filtré ([ACT-6](20-activity.md#critères-dacceptation)).*
- **MEA-29** Pour un utilisateur en `Europe/Paris`, un relevé stocké à `2027-10-31T01:30Z` (seconde occurrence de 02:30, affichée « 02:30 ») et enregistré de nouveau sans changer sa date ni son heure garde son instant, au lieu de reculer à 00:30 UTC comme un nouveau relevé saisi à « 02:30 » (MEA-14).
- **MEA-30** Un relevé (création, modification, suppression) envoyé pendant l'archivage du bac, qui attend la fin de l'archivage, est refusé avec la notification « bac archivé », et rien n'est modifié.
- **MEA-31** Modifier un relevé applique les règles de date de la création (MEA-5, MEA-14) : une date au-delà de 5 minutes dans le futur, une date locale antérieure à la mise en service ou une heure inexistante dans le fuseau de l'utilisateur sont refusées, et le relevé reste inchangé.
- **MEA-32** *Remplacé par [ACT-8](20-activity.md#critères-dacceptation).*
