# 16 — Mise à jour en direct

> La présentation du tableau de bord, de l'agenda et du nombre d'éléments dus est celle de la [refonte de l'interface](19-interface-redesign.md).

## Objectif
Une page ouverte se met à jour toute seule quand un bac change ailleurs : une mesure envoyée par un capteur, un relevé saisi par un membre ou par un assistant, une tâche faite depuis un autre appareil. Le tableau de bord, les graphes, l'accueil, la page « À faire » et l'agenda montrent ce qui est vrai maintenant, sans qu'on ait à recharger la page.

## User stories
- En tant qu'utilisateur, je veux que la tuile de température de mon bac suive les envois de mon thermomètre pendant que je la regarde.
- En tant que membre d'un bac partagé, je veux voir apparaître le relevé que le propriétaire vient de saisir, sans recharger.
- En tant qu'utilisateur, je veux qu'une tâche que je coche sur mon téléphone disparaisse de « À faire » sur l'ordinateur resté ouvert.
- En tant qu'utilisateur, je veux qu'un relevé saisi par mon assistant apparaisse sur la page ouverte.

## Règles métier

### Changements d'un bac ([ADR 0014](../adr/0014-events-metier-signal-sans-donnees.md))
- Un **changement** d'un vivarium relève de l'un de trois **sujets** :
  - **mesures** (`measures`) : un relevé enregistré, corrigé ou supprimé ([06](06-measures.md)) ; un envoi de capteur qui enregistre au moins une mesure ; une mesure de capteur supprimée ; une période de mesures de capteur supprimée ([12](12-sensors.md)) ;
  - **journal** (`log`) : une entrée du journal enregistrée, corrigée ou supprimée ([13](13-log.md)), y compris celle qui réalise une tâche récurrente ou une entrée prévue ([15](15-routine.md)) ; un habitant créé, modifié ou supprimé ([17](17-population.md#ajouts-à-la-feature-16)), y compris un habitant prévu ([18](18-planned-inhabitants.md#ajouts-à-la-feature-16)) ;
  - **routine** (`routine`) : une tâche récurrente créée, modifiée ou supprimée ; une entrée prévue créée, modifiée ou abandonnée ([15](15-routine.md)).
- Un changement compte quelle que soit son origine : l'interface, un assistant ([08](08-mcp.md)) ou un capteur. Il compte aussi pour son auteur, dont les autres onglets et appareils se mettent à jour.
- Une écriture qui ne change rien n'est pas un changement. C'est le cas d'un envoi de capteur dont aucune mesure n'est enregistrée (toutes refusées ou ignorées, ou envoi refusé en entier), et d'une suppression qui ne trouve plus rien à supprimer (déjà supprimé par une requête simultanée, période vide).
- La **configuration** d'un bac n'entre pas dans cette feature : mesures suivies, plages cibles, rythmes et péremptions, informations du bac, couverture et cadrage ([22](22-gallery.md)), archivage, partage, et les capteurs eux-mêmes (création, nom, état, jeton). Les **photos** n'y entrent pas non plus, y compris jointes à une entrée du journal : aucune page qui suit le journal n'affiche ses entrées ([23](23-log-photos.md#mise-à-jour-en-direct-16)). Une page ouverte ne voit ces modifications qu'à son prochain chargement.

### Events
- Chaque changement est un **event métier** de l'emitter d'Adonis. Le service qui l'écrit l'émet **après la validation de sa transaction**. Ainsi, une page qui recharge voit forcément le changement, et une écriture annulée (erreur, conflit, bac archivé entre-temps) n'émet rien.
- Le nom de l'event dit ce qui s'est passé. L'event ne porte que le vivarium concerné : rien d'autre ne lit son contenu aujourd'hui.

| Sujet | Event | Émis par |
|---|---|---|
| mesures | `ReadingRecorded`, `ReadingCorrected`, `ReadingDeleted` | `ReadingService` |
| mesures | `DeviceMeasuresReceived`, `DeviceMeasureDeleted`, `DeviceMeasuresPurged` | `DeviceMeasureService` |
| journal | `LogEntryRecorded`, `LogEntryCorrected`, `LogEntryDeleted` | `LogEntryService` |
| journal | `InhabitantCreated`, `InhabitantUpdated`, `InhabitantDeleted` | `InhabitantService` |
| routine | `RecurringTaskCreated`, `RecurringTaskUpdated`, `RecurringTaskDeleted` | `RoutineService` |
| routine | `PlannedEntryCreated`, `PlannedEntryUpdated`, `PlannedEntryDropped` | `RoutineService` |

- Une écriture émet un seul event par sujet, même si elle touche plusieurs lignes : un relevé de cinq mesures émet un `ReadingRecorded`, une période de capteur supprimée émet un `DeviceMeasuresPurged`. Une entrée du journal qui réalise une entrée prévue émet seulement `LogEntryRecorded` : la prévision disparaît avec elle (ou garde le reste d'une arrivée partielle), dans la même transaction. Deux écritures touchent deux sujets et émettent deux events : prévoir un nouvel habitant (`InhabitantCreated` et `PlannedEntryCreated`) et renoncer à la dernière prévision d'un habitant prévu, qui supprime sa fiche (`PlannedEntryDropped` et `InhabitantDeleted`) ([18](18-planned-inhabitants.md#ajouts-à-la-feature-16)).
- L'échec d'un listener ne fait jamais échouer l'écriture, qui est déjà validée : l'erreur est journalisée (`emitter.onError`) et la réponse reste celle de l'écriture.

### Signal
- Un listener traduit chaque event en **signal**, diffusé avec `@adonisjs/transmit` (Server-Sent Events) sur le **canal de chaque utilisateur** qui voit le bac **au moment de l'émission** : `users/<id>` du propriétaire et de chacun des membres. Le listener lit ces utilisateurs en une seule requête.
- Le signal contient l'identifiant du vivarium et le sujet, par exemple `{ "vivariumId": "…", "topic": "measures" }`. Il ne contient **aucune autre donnée** : ni valeur, ni objet, ni auteur. La page qui le reçoit redemande ses données au serveur par un rechargement partiel d'Inertia. Ce rechargement passe par les mêmes contrôleurs, policies, transformers et fuseau que le chargement de la page.
- Un membre retiré du partage ne reçoit plus aucun signal de ce bac à partir de son retrait. Sa page ouverte reste comme elle est jusqu'à son prochain chargement, qui répond alors 404 comme toute route du bac ([11](11-sharing.md)).
- Le serveur envoie un ping sur le flux toutes les 30 secondes, pour qu'un proxy ne le coupe pas faute d'activité.
- Le serveur garde ses abonnés en mémoire : une instance de l'application tourne donc en **un seul processus**. Plusieurs processus derrière un répartiteur ne se transmettraient pas les signaux ([déploiement](../deployment.md#mise-à-jour-en-direct)).

### Abonnement
- Chaque onglet ouvre au plus **un flux**, abonné au seul canal `users/<id>` de l'utilisateur connecté. S'abonner au canal d'un autre utilisateur, ou à un canal inconnu, est refusé. Le refus est la réponse de Transmit (400) : ce n'est pas une route d'un vivarium, la règle du 404 ([11](11-sharing.md)) ne s'y applique pas.
- Les routes de Transmit (`/__transmit/*`) demandent une session. Sans session, elles répondent **401**, sans redirection vers la connexion et sans mémoriser l'URL demandée : après s'être connecté, on n'est jamais renvoyé vers le flux.
- L'abonnement et le désabonnement sont des `POST` de la session : ils portent le jeton CSRF, que le client de Transmit lit dans le cookie `XSRF-TOKEN`. Sans jeton valide, ils répondent 403 (401 sans session), sans redirection : le client de Transmit prendrait une redirection suivie pour un abonnement réussi.
- Les URLs `/__transmit/*` sont celles du paquet, construites par son client. C'est une exception à `urlFor`, car ces routes ne sont pas déclarées dans `start/routes.ts`.

### Pages qui se mettent à jour
| Page | Signaux suivis | Sur `measures` | Sur `log` et `routine` |
|---|---|---|---|
| Accueil (`/`) | tous | cartes et liste « À faire » | cartes et liste « À faire » |
| Tableau de bord (`/vivariums/:id`) | ceux de ce bac | tuiles et bloc « À faire » ([19](19-interface-redesign.md#tableau-de-bord-07-10-14)) | bloc « À faire » ; options des champs « Réalise » et habitant de la fenêtre « Ajouter » ([17](17-population.md#ajouts-à-la-feature-16)) |
| Graphe (`/vivariums/:id/charts/:code`) | ceux de ce bac | série | options des champs « Réalise » et habitant |
| « À faire » (`/vivariums/:id/todo`) | ceux de ce bac | onglet affiché : les quatre sections de l'agenda (Agenda), ou la liste (Routine, Prévu) | idem, et options des champs « Réalise » et habitant |
| Agenda global (`/agenda`) | tous | les quatre sections de l'agenda | idem, et options des champs « Réalise » et habitant |

- Sur ces pages, le nombre dû de la navigation est rechargé à chaque signal.
- « À faire » et l'agenda global rechargent aussi la date d'aujourd'hui, dans tous les onglets : elle place les lignes (« Aujourd'hui », « demain »). Une page restée ouverte après minuit passe donc au nouveau jour à son premier rechargement.
- Les pages d'un bac **archivé** n'ouvrent pas de flux : le bac est en lecture seule et ses données ne changent plus.
- Les autres pages n'ouvrent pas de flux : Activité (avec ses corrections en place), population et page d'un habitant, photos, réglages, mesures suivies, partage, capteurs. Recharger ces pages pendant qu'on corrige une ligne gênerait plus qu'il n'aiderait.
- Seules les props listées sont rechargées. Un graphe ne recalcule pas sa série quand on coche une tâche, et le tableau de bord ne recalcule pas ses tuiles pour une entrée du journal. Les options des fenêtres et les suggestions du journal ne sont rechargées que si une fenêtre les a déjà chargées.
- **Agenda** : ce qui est dû, les 7 prochains jours, « Plus tard » et « Sans date » sont relus en une seule réponse, qui **remplace** les lignes affichées : un jour vidé disparaît, aucun jour n'est en double, et le défilement est conservé ([15](15-routine.md#onglet--agenda-)).
- La période d'un graphe et l'onglet de « À faire » sont conservés.
- Une fenêtre ouverte (« Ajouter », « Prévoir », confirmation) reste ouverte et garde sa saisie, y compris ce qui est choisi dans « Réalise ». Les options de « Réalise » restent celles de l'ouverture de la fenêtre et sa présélection n'est pas recalculée. Si la tâche ou la prévision choisie a été réalisée ou supprimée ailleurs, l'envoi est refusé avec le message de la [15](15-routine.md) sur le champ.

### Flux et rechargements dans le navigateur
- Le flux est ouvert seulement côté navigateur, une fois la page montée, jamais pendant le rendu SSR.
- Les signaux sont **regroupés** : la page attend 2 secondes après le premier signal, puis recharge une seule fois les props de tous les sujets reçus pendant ce temps. Plusieurs envois de capteurs qui arrivent dans ces 2 secondes ne donnent qu'un rechargement.
- Une page ne lance jamais deux rechargements à la fois : un signal qui arrive pendant un rechargement est gardé pour le suivant.
- **Onglet caché** : le flux est fermé. Quand l'onglet redevient visible, la page rouvre le flux et, une fois l'abonnement confirmé, recharge une fois toutes ses props suivies. Seuls les onglets visibles gardent donc une connexion ouverte.
- **Coupure** (réseau, redémarrage du serveur, réponse d'erreur du proxy) : la page rouvre elle-même le flux, après un délai qui double à chaque échec (1 s, 2 s, 4 s… jusqu'à 1 minute). Une fois l'abonnement confirmé, elle recharge une fois toutes ses props suivies, puisque les signaux émis pendant la coupure sont perdus.
- Un rechargement déclenché par un signal qui échoue faute de réseau n'affiche pas de notification : la page reste comme elle est jusqu'au signal suivant ou à la reconnexion (exception à la [09](09-pwa.md#erreur-réseau-pendant-la-navigation)).

### Ce qui ne change pas
- Rien n'apparaît à l'écran pour signaler la mise à jour : ni pastille « en direct », ni mise en valeur de ce qui vient de changer. Seules les valeurs changent ([ui.md](../ui.md#actions)).
- Aucun réglage, ni dans le profil ni dans l'environnement. Si un proxy retient le flux, la page ne se met simplement pas à jour toute seule, et le reste de l'application fonctionne comme avant.
- Aucun outil MCP : un assistant lit les données à chaque appel et n'a pas de page à tenir à jour. Ses écritures émettent les mêmes events que l'interface.
- Rien n'est stocké en base : ni event, ni signal, ni abonnement.
- La **dernière activité** ([CONTEXT](../CONTEXT.md#instance-et-utilisateurs)) compte l'ouverture du flux et les rechargements, comme toute requête de la session. Comme un onglet caché ferme son flux, seul un onglet visible garde un utilisateur actif.

### Ajouts à la feature 09
- Le service worker n'intercepte que les navigations et `/assets/*` : il ne met pas en cache et n'intercepte pas `/__transmit/*`.
- Exception à la notification d'erreur réseau : un rechargement déclenché par un signal échoue sans notification.

### Ajouts à la feature 15
- Un rechargement partiel de la page « À faire » ou de l'agenda global relit toutes les sections de l'agenda, et ne calcule que celles demandées.

## Données
Aucune table ni colonne. Le listener lit `vivariums.user_id` et `vivarium_members`, en une seule requête par event.

## Routes et pages
| Méthode | Route | Action | Page |
|---|---|---|---|
| GET | `/__transmit/events` | flux SSE de Transmit | — |
| POST | `/__transmit/subscribe` | abonnement au canal `users/<id>`, seulement le sien | — |
| POST | `/__transmit/unsubscribe` | désabonnement | — |

Ces routes sont enregistrées par Transmit (`transmit.registerRoutes`), derrière le middleware `auth` : aucune n'est ouverte sans session.

## Critères d'acceptation

### Events
- **LIV-1** Enregistrer, corriger puis supprimer un relevé depuis l'interface émet `ReadingRecorded`, `ReadingCorrected` puis `ReadingDeleted`, une fois chacun, avec le vivarium. Un relevé refusé (validation, conflit de minute, bac archivé) n'émet rien.
- **LIV-2** Un envoi de capteur qui enregistre une mesure ou plus émet un seul `DeviceMeasuresReceived`. Un envoi dont toutes les mesures sont refusées ou ignorées n'émet rien, pas plus qu'un envoi refusé en entier (422, 401, bac archivé).
- **LIV-3** Supprimer une mesure de capteur émet `DeviceMeasureDeleted`. Supprimer une période émet un seul `DeviceMeasuresPurged`, et une période sans mesure n'émet rien.
- **LIV-4** Enregistrer, corriger et supprimer une entrée du journal émettent `LogEntryRecorded`, `LogEntryCorrected` et `LogEntryDeleted`. L'entrée qui réalise une entrée prévue émet seulement `LogEntryRecorded`.
- **LIV-5** Créer, modifier et supprimer une tâche récurrente, puis créer, modifier et abandonner une entrée prévue, émettent chacun une fois l'event correspondant de la table.
- **LIV-6** Les outils MCP d'écriture (`create_reading`, `update_reading`, `create_log_entry`, `update_log_entry`, `create_recurring_task`, `update_recurring_task`, `create_planned_entry`, `update_planned_entry`) émettent les mêmes events que l'interface.
- **LIV-7** Un relevé dont la transaction échoue après avoir commencé à écrire (conflit avec une mesure manuelle de la même minute, détecté après le verrou du bac) n'émet aucun event.
- **LIV-8** Modifier une mesure suivie, une plage cible ou un rythme, archiver un bac ou créer un capteur n'émet aucun event de cette feature.
- **LIV-9** Quand un listener lève une erreur, l'écriture répond comme sans elle (redirection ou 200) et la donnée est en base.

### Signal
- **LIV-10** Un relevé sur un bac partagé diffuse `{ vivariumId, topic: "measures" }` sur le canal du propriétaire et sur celui de chaque membre, et sur aucun autre canal. Les events du journal diffusent `log`, ceux de la routine `routine`.
- **LIV-11** Un membre retiré du partage ne reçoit plus les signaux du bac.
- **LIV-12** Le signal ne contient que `vivariumId` et `topic`.

### Abonnement
- **LIV-13** Avec un flux ouvert, un utilisateur s'abonne à son propre canal (204). S'abonner au canal d'un autre utilisateur ou à `vivariums/<id>` est refusé (400) et ne crée aucun abonnement.
- **LIV-14** Sans session, `/__transmit/events` et `/__transmit/subscribe` répondent 401, avec ou sans jeton CSRF, et ne mémorisent aucune URL de retour : se connecter ensuite mène à l'accueil.
- **LIV-15** Un abonnement ou un désabonnement sans jeton CSRF répond 403 et n'est pas pris en compte.

### Rechargements partiels
- **LIV-16** Un rechargement partiel limité aux tuiles du tableau de bord ne calcule ni la fenêtre « Ajouter » ni le bloc « À faire », et un rechargement limité à ce bloc ne calcule pas les tuiles ; un rechargement limité à la série du graphe ne calcule pas les options de « Réalise ».
- **LIV-17** Après un envoi de capteur, un rechargement partiel de l'accueil limité aux cartes et à « À faire », du tableau de bord limité aux tuiles et au bloc « À faire », et de l'agenda global limité à ce qui est dû, renvoie les nouvelles valeurs.
- **LIV-18** Sur l'agenda global et la page « À faire », un rechargement partiel des 7 prochains jours, de « Plus tard » et de « Sans date » renvoie les lignes à jour, qui remplacent celles affichées. Un jour qu'une entrée du journal a vidé n'y figure plus. Après minuit, la date d'aujourd'hui est rechargée avec les lignes du nouveau jour.

### Navigateur (vérifiés à la main)
La suite de tests n'a que des tests fonctionnels ([architecture](../architecture.md#tests)). Ces critères sont vérifiés à la main sur la PR, avec deux navigateurs connectés au même bac.
- **LIV-19** *(à la main)* Un envoi de capteur met à jour la tuile et le graphe ouverts dans les 3 secondes environ. Un relevé saisi dans le second navigateur apparaît sur l'accueil et le tableau de bord du premier.
- **LIV-20** *(à la main)* Trois envois de capteur en moins de 2 secondes donnent un seul rechargement (onglet Réseau des outils de développement).
- **LIV-21** *(à la main)* Un onglet caché n'a pas de flux ouvert. Quand il redevient visible, il rouvre le flux puis recharge une fois.
- **LIV-22** *(à la main)* Après un redémarrage du serveur derrière le proxy, la page rouvre son flux d'elle-même et recharge une fois, sans notification.
- **LIV-23** *(à la main)* Une tâche faite depuis le second navigateur disparaît de « À faire » et de l'agenda du premier, qui a défilé, sans jour en double et sans perte de position. Une page « À faire » ou un agenda laissé ouvert après minuit affiche le nouveau jour au premier changement ou au retour au premier plan.
- **LIV-24** *(à la main)* La fenêtre « Ajouter » ouverte en cours de saisie garde ses valeurs et sa sélection de « Réalise » pendant qu'un signal recharge la page.
