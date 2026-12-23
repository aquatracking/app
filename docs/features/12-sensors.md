# 12 — Capteurs

> La [refonte de l'interface](19-interface-redesign.md) change la place de la page « Capteurs », onglet des Réglages, et l'affichage des mesures de capteur, déplacé dans « [Activité](20-activity.md#mesures-de-capteur) ». Cette page décrit ce qui est en place tant que l'étape concernée n'est pas livrée.

## Objectif
Recevoir les valeurs d'un appareil qui mesure lui-même un bac (thermomètre, sonde pH…), par exemple depuis Home Assistant, sans saisie à la main : elles s'ajoutent aux tuiles et aux graphes, et une sonde défectueuse se repère et se corrige.

## User stories
- En tant que propriétaire, je veux brancher le thermomètre de mon bac, déjà dans Home Assistant, pour que sa température s'affiche sur le tableau de bord et les graphes.
- En tant que propriétaire, je veux voir quand un capteur a envoyé pour la dernière fois et pourquoi un envoi a été refusé, sans lire les logs de Home Assistant.
- En tant que propriétaire, je veux désactiver une sonde que je n'utilise plus, puis la réactiver des mois plus tard, sans perdre ce qu'elle a mesuré.
- En tant que propriétaire ou membre, je veux retrouver les valeurs envoyées par une sonde défectueuse et les supprimer, une par une ou sur une période.
- En tant qu'utilisateur, je veux que mes relevés restent lisibles dans l'historique, sans être noyés sous les valeurs d'un capteur.
- En tant qu'utilisateur, je veux que mon assistant sache quels capteurs équipent un bac.

## Règles métier

### Capteur ([CONTEXT](../CONTEXT.md#mesures))
- Un **capteur** (`Device`) appartient à un seul vivarium, pour toujours : il ne change jamais de bac. Pour brancher la sonde ailleurs, on en crée un autre.
- Il a un **nom**, obligatoire, de 100 caractères au plus, unique sur le vivarium sans tenir compte de la casse, capteurs désactivés compris : une ligne de l'historique le désigne sans ambiguïté. Pas de limite au nombre de capteurs.
- Il a au plus **un jeton** à la fois, sans expiration, qui l'authentifie. Le jeton n'est affiché **qu'une fois**, à sa création ; seul son hash est gardé. Remplacer un jeton (réactivation, régénération) se fait dans une transaction qui verrouille le capteur (`FOR UPDATE`) : deux demandes simultanées ne laissent qu'un jeton, celui de la dernière, qui est celui affiché.
- Il est **actif** ou **désactivé** :
  - **désactiver** rend son jeton inutilisable : les envois suivants sont refusés (401). Le jeton est **gardé** en base, pour que ces refus ne comptent pas comme des échecs d'authentification : une sonde désactivée mais encore branchée dans Home Assistant ne fait pas bloquer l'adresse IP des autres capteurs ([limitation de débit](#limitation-de-débit)). Le capteur reste dans la liste avec ses mesures, qui continuent de le désigner ;
  - **réactiver** remplace son jeton par un **nouveau**, affiché une fois ; l'ancien reste refusé. Il garde son nom et toutes ses mesures, y compris celles d'avant la pause.
- **Régénérer le jeton** d'un capteur actif (jeton perdu) remplace l'ancien, qui cesse de fonctionner aussitôt. Sur un capteur désactivé, la régénération est refusée avec une notification : c'est la réactivation qui donne un nouveau jeton.
- Créer ou renommer un capteur se fait dans une transaction qui verrouille le bac en lecture et revérifie qu'il n'est pas archivé. Si une demande simultanée prend le même nom entre la validation et l'écriture, l'index unique la refuse et le nom reçoit le même message que la validation, jamais une erreur serveur.
- Un capteur ne peut être **supprimé** que s'il n'a **aucune mesure** (capteur créé par erreur, essai). Sinon, seule la désactivation est proposée : ses mesures garderaient sinon une source sans capteur. Pas de suppression en cascade des mesures, pas de corbeille.
- Le capteur garde son **dernier envoi** : date, résultat (`accepted`, `partial`, `rejected`) et, s'il y en a, les motifs de refus de chaque mesure. Ils sont mis à jour à chaque envoi authentifié d'un capteur actif, refusé compris, mais pas pour un envoi au jeton invalide, d'un capteur désactivé, au JSON mal formé ni limité (429).

### Ce que chacun peut faire
| Action | Propriétaire | Membre | Assistant ([08](08-mcp.md)) |
|---|---|---|---|
| Voir les capteurs : nom, état, dernier envoi et ses motifs de refus | oui | oui | oui (`get_vivarium`) |
| Voir le guide Home Assistant | oui | non | non |
| Créer, renommer, désactiver, réactiver, supprimer un capteur, régénérer son jeton | oui | non | non |
| Voir les mesures de capteur dans l'historique (filtre « Source ») | oui | oui | non (`list_readings` ne liste que les relevés) |
| Supprimer une mesure de capteur ou une période | oui | oui | non |

- Toutes les routes passent par `VivariumPolicy`, avec les réponses du partage ([11](11-sharing.md)) : 404 pour qui n'est ni propriétaire ni membre ; un membre qui tente une action du propriétaire est refusé avec la notification « Réservé au propriétaire du bac ». Supprimer des mesures de capteur utilise la même action de la policy que les relevés.
- Un `:deviceId` qui n'est pas un capteur de ce vivarium, ou un `:measureId` qui n'est pas une mesure de capteur de ce vivarium, répond 404.

### Vivarium archivé
- Les envois de ses capteurs sont refusés (`vivarium_archived`), et le motif s'affiche comme dernier envoi. Les capteurs ne sont pas désactivés pour autant : désarchiver le bac suffit à reprendre les envois.
- La page des capteurs reste consultable. Créer, renommer, réactiver un capteur, régénérer un jeton et supprimer des mesures de capteur sont refusés avec la notification « bac archivé », comme un relevé ([04](04-vivariums.md)).
- **Désactiver** reste possible, comme retirer un membre ([11](11-sharing.md)) : couper un accès ne modifie pas le bac. Supprimer un capteur sans mesure aussi.
- Un envoi ou une action en cours pendant l'archivage suit la règle du relevé : sa transaction verrouille le bac en lecture et revérifie qu'il n'est pas archivé ([06](06-measures.md)).

### Envoi de mesures (`POST /api/device/measures`)
- Authentifié par le jeton du capteur : en-tête `Authorization: Bearer <jeton>`. Ni session, ni cookie, ni jeton CSRF (route exclue de la protection CSRF). Le vivarium est celui du capteur : il ne figure pas dans la requête.
- Corps JSON :
  ```json
  { "measures": [{ "type": "temperature", "value": 25.3 }, { "type": "humidity", "value": 81 }] }
  ```
  - `type` : code d'un type du catalogue ([05](05-tracked-measures.md)) ;
  - `value` : nombre JSON (pas de chaîne, pas de virgule décimale) ;
  - de 1 à 20 mesures, chaque type au plus une fois.
  
  Un JSON **mal formé** est refusé par le bodyparser, qui passe avant l'authentification : **400**, sans capteur identifié, donc sans mise à jour du dernier envoi. Un JSON valide qui ne respecte pas ce format (`measures` absent ou vide, plus de 20 entrées, type en double, code inconnu du catalogue, valeur qui n'est pas un nombre) est **refusé en entier** (422) : rien n'est enregistré.
- **Instant** : celui de la réception par le serveur, **tronqué à la minute** ([ADR 0010](../adr/0010-mesures-capteur-minute.md)). L'appareil ne fournit pas l'instant.
- **Décimales** : la valeur est **arrondie** à la précision maximale du type (`decimals`), au demi supérieur (`25.3456` → `25.3`). Un capteur ne peut pas s'adapter aux décimales comme un humain : contrairement au relevé, on n'en refuse pas. Les bornes de plausibilité s'appliquent à la valeur **arrondie** : un pH (deux décimales) de `14.004` devient `14` et est accepté, `14.005` devient `14.01` et est refusé.
- Chaque mesure est ensuite traitée **seule** :
  - **refusée** si le type n'est pas suivi par le vivarium (`not_tracked`) ou si la valeur arrondie sort des bornes de plausibilité (`out_of_bounds`). Le type n'est jamais ajouté aux mesures suivies automatiquement ;
  - **ignorée** (`manual_exists`) si une mesure **manuelle** du même type existe déjà à cette minute : une saisie humaine n'est jamais écrasée ;
  - sinon **enregistrée** (`source = device`, rattachée au capteur). Si une mesure de capteur du même type existe déjà à cette minute, de ce capteur ou d'un autre, elle est **remplacée** (valeur et capteur) : le dernier envoi de la minute gagne.
- Refusées pour toutes les mesures, sans examen de chacune : vivarium archivé (`vivarium_archived`), minute antérieure à la mise en service du vivarium, en date locale du propriétaire (`before_start`).
- La transaction de l'envoi verrouille aussi le capteur en lecture (`FOR SHARE`) et le relit : un envoi qui attend la désactivation ou la suppression du capteur est refusé (401), sans mise à jour du dernier envoi.
- Les mesures valides sont enregistrées dans une transaction ; deux envois simultanés sur la même minute ne produisent ni doublon ni erreur serveur (la contrainte unique tranche, le dernier écrit gagne).
- **Réponse** :
  - **200** si au moins une mesure est enregistrée ou ignorée, avec le détail de chaque mesure ;
  - **422** si aucune ne l'est (format invalide, ou toutes refusées), avec le même détail quand le corps est valide ;
  - **400** pour un JSON mal formé, sans détail ;
  - **401** pour un jeton absent, inconnu, ou d'un capteur désactivé ;
  - **429** au-delà de la limite de débit, avec `Retry-After`.
  ```json
  {
    "measuredAt": "2026-12-04T17:15:00.000Z",
    "measures": [
      { "type": "temperature", "status": "stored", "value": 25.3 },
      { "type": "humidity", "status": "rejected", "reason": "not_tracked", "message": "L'humidité n'est pas suivie sur ce bac." }
    ]
  }
  ```
  `status` vaut `stored`, `ignored` ou `rejected` ; `reason` est un code stable, `message` est dans la langue du **propriétaire** du vivarium.
- **Dernier envoi** du capteur : `accepted` si toutes les mesures sont enregistrées ou ignorées, `partial` si certaines sont refusées, `rejected` si rien n'est enregistré. Un corps au format invalide (JSON valide, voir plus haut) est noté `rejected` avec le motif `invalid_body`.

### Relevés manuels et mesures de capteur ([ADR 0010](../adr/0010-mesures-capteur-minute.md))
- La contrainte unique (`vivarium_id`, `measure_type_id`, `measured_at`) vaut toutes sources confondues : un type n'a qu'une valeur par minute sur un vivarium.
- La **saisie humaine gagne dans les deux sens** :
  - un envoi de capteur qui tombe sur une minute où le type a une mesure manuelle est ignoré (voir plus haut) ;
  - un relevé, nouveau ou modifié ([06](06-measures.md)), dans l'interface ou par un assistant ([08](08-mcp.md)), qui tombe sur une minute où le capteur a déjà envoyé le même type **remplace** la mesure du capteur, dans sa transaction, sans conflit ni message. Le conflit du relevé ne porte que sur les mesures manuelles.
- Le remplacement est **atomique**, dans les deux sens : chaque écriture est un seul `INSERT … ON CONFLICT … DO UPDATE … WHERE source = 'device'` ([ADR 0010](../adr/0010-mesures-capteur-minute.md)), jamais une suppression suivie d'une insertion. Un envoi de capteur qui arrive pendant l'enregistrement d'un relevé sur la même minute ne fait donc jamais échouer le relevé : selon l'ordre, le relevé remplace la mesure du capteur, ou l'envoi est ignoré.
- Un **relevé** n'existe que par ses mesures **manuelles** : modifier ou supprimer un relevé ne touche jamais une mesure de capteur à la même minute, et une minute qui n'a que des mesures de capteur n'est pas un relevé (modification et suppression répondent 404, [06](06-measures.md)).

### Affichage ([07](07-charts.md), [10](10-target-ranges.md))
- Les mesures de capteur comptent comme les autres pour : la dernière valeur et l'ancienneté d'une tuile, son état, les pastilles de l'accueil, la mini-courbe, les graphes et leurs statistiques, ainsi que l'échéance, le niveau et la liste « À faire » ([14](14-measure-schedule.md)).
- Les graphes gagnent une plage **24 heures** glissantes ([07](07-charts.md)), pour suivre une journée de mesures de capteur.
- **Variation** d'une tuile dont la dernière valeur vient d'un capteur : écart avec la dernière mesure du même type (toutes sources) prise **entre 48 h et 24 h** avant la dernière valeur (bornes comprises), affiché « sur 24 h ». Sans mesure dans cette fenêtre (capteur récent, coupure), pas de variation : un écart avec une valeur plus ancienne ne serait pas « sur 24 h ». Une dernière valeur manuelle garde la variation par rapport à la mesure précédente.
- **Mini-courbe** : si un type a plus de 100 mesures sur les 30 jours de la tuile, elle affiche la moyenne d'intervalles de 12 heures (la plus petite durée de la liste des graphes qui découpe 30 jours en 100 intervalles au plus), sans bande min–max ; sinon les valeurs brutes. Toujours une seule requête pour toutes les tuiles.
- Le **dernier relevé** (cartes de l'accueil et des archivés, `list_vivariums`) ne compte que les mesures manuelles : un capteur ne cache pas l'absence de test. La **plus ancienne mesure**, qui borne la date de mise en service ([04](04-vivariums.md)), compte toutes les sources : le message de refus parle de « mesure » et non de « relevé », pour désigner aussi une mesure de capteur absente de l'historique des relevés. Depuis [13](13-log.md#ajouts-à-la-feature-04), il parle de « mesure ou entrée du journal ».
- **Indicateur de capteur** : une dernière valeur qui vient d'un capteur est suivie d'une icône discrète (la même que la section Capteurs de la barre latérale), sans couleur ni badge, sur la tuile (à côté de l'ancienneté) et dans la « dernière valeur » des statistiques du graphe. Une infobulle (au survol, et au clavier sur le graphe ; pas au toucher), aussi lue par les lecteurs d'écran, nomme le capteur : « Envoyée par le capteur Thermomètre », désactivé compris. Une valeur manuelle n'a pas d'icône. L'indicateur ne dit pas si le capteur s'est tu (le niveau « à mesurer » d'une mesure suivie non plus, [14](14-measure-schedule.md) : le silence d'un capteur est une feature de la [feuille de route](../vision.md#mesures)) ; `get_series` ne donne pas la source de la dernière valeur (`get_vivarium` la donne).
- Le graphe lui-même ne distingue pas encore la source des points ([feuille de route](../vision.md#feuille-de-route)).

### Historique ([06](06-measures.md))
- L'historique gagne un filtre **Source**, dans l'URL (`?source=`) : « Relevés » (défaut, `manual`), « Tous les capteurs » (`devices`) ou un capteur précis (son identifiant), désactivés compris. Il se combine avec le filtre par type ; changer de source retire le type choisi, qui peut ne pas avoir de mesure de la nouvelle source. Une source inconnue renvoie une liste vide. Le filtre n'est proposé que si le vivarium a au moins un capteur.
- « Relevés » est l'historique actuel, inchangé : les mesures de capteur n'y apparaissent jamais.
- Le filtre par type propose les types qui ont au moins une mesure **de la source choisie** : un type mesuré seulement par un capteur n'est pas proposé avec « Relevés ».
- Avec une source capteur, l'historique n'est **pas groupé par minute** : une ligne par mesure (date et heure, paramètre, valeur, nom du capteur), de la plus récente à la plus ancienne, **50 par page**. Deux capteurs, ou deux types d'un même capteur, à la même minute donnent plusieurs lignes.
- Chaque ligne a une seule action, **Supprimer**, confirmée : une valeur de capteur ne se corrige pas. Après suppression, l'historique revient avec les mêmes filtres et la même page.
- Les valeurs sont colorées selon la plage cible actuelle, comme les relevés ([10](10-target-ranges.md#historique-06)).

### Supprimer une période
- Sur la page des capteurs, l'action « Supprimer des mesures » d'un capteur ouvre une fenêtre : début et fin (date et heure, dans le fuseau de l'utilisateur, fin comprise) et, facultativement, un paramètre.
- Avant d'envoyer, la fenêtre affiche le **nombre de mesures** de ce capteur qui seront supprimées, calculé par le serveur pour la période choisie ; « Supprimer » reste inactif tant que ce nombre n'est pas connu ou qu'il vaut zéro. La suppression est ensuite confirmée par un `AlertDialog` qui rappelle ce nombre.
- Ne supprime que les mesures **de ce capteur** : ni les relevés, ni les mesures d'un autre capteur.
- Début après la fin : refusé avec un message sur le champ. Heure inexistante ou ambiguë au changement d'heure : mêmes règles que le relevé ([06](06-measures.md)).

### Page « Capteurs » (`/vivariums/:id/devices`)
- Section **Capteurs** de la barre latérale du vivarium, entre Paramètres suivis et Partage ([ui.md](../ui.md)), visible du propriétaire et des membres, y compris sur un bac archivé.
- Liste des capteurs, actifs puis désactivés, chacun par nom :
  - état (actif, désactivé) ;
  - dernier envoi : ancienneté (« il y a 2 min »), résultat et motifs de refus traduits dans la langue de celui qui regarde (« en partie refusé : l'humidité n'est pas suivie sur ce bac ») ; « Jamais » si aucun envoi ;
  - menu `⋯` : « Supprimer des mesures » (propriétaire et membres, seulement si le capteur a des mesures) et, pour le propriétaire, « Renommer », « Régénérer le jeton », « Désactiver » ou « Réactiver », « Supprimer » (seulement sans mesure). Désactiver, régénérer et supprimer sont confirmés.
- Pour le propriétaire : « Nouveau capteur », action principale de l'en-tête (masquée sur un bac archivé), qui ouvre une fenêtre avec le nom.
- Sans capteur : une explication (un capteur envoie lui-même ses mesures, par exemple depuis Home Assistant) et, pour le propriétaire, l'invitation à en créer un.
- **Jeton affiché une fois** : après la création, la réactivation ou la régénération, la page affiche le jeton dans une fenêtre, avec un bouton pour le copier et le guide Home Assistant rempli avec ce jeton. Il passe par un flash à usage unique, comme un lien d'invitation généré ([architecture](../architecture.md#rendu-et-formulaires)) : recharger la page ne le montre plus.

### Guide Home Assistant
- Section de la page des capteurs, pour le propriétaire seulement. Il n'y a rien à installer dans Home Assistant : une ligne de `secrets.yaml`, un `rest_command` et une automatisation suffisent.
- Le guide donne trois blocs à copier, dans l'ordre, remplis avec l'URL de l'instance (`APP_URL`) et, dans la fenêtre du jeton, avec le jeton et le nom du capteur ; il liste aussi les paramètres suivis du bac avec leur code et leur **unité** (l'entité Home Assistant doit être dans la même unité, par exemple °C).
  1. **Le jeton dans `secrets.yaml`**. `!secret` ne peut remplacer qu'une valeur entière : le secret contient donc `Bearer ` suivi du jeton. Le jeton n'apparaît jamais dans `configuration.yaml` ni dans une automatisation.
     ```yaml
     aquatracking_thermometre: "Bearer <jeton>"
     ```
  2. **La commande dans `configuration.yaml`** : une par capteur, donc par jeton, **paramétrée** par la liste de mesures qu'on lui passe. Elle ne connaît ni l'entité ni le type. Si `configuration.yaml` a déjà une clé `rest_command:`, on y ajoute seulement la commande : une clé en double écraserait l'autre. On recharge ensuite les commandes REST (Outils de développement › YAML), sans redémarrer.
     ```yaml
     rest_command:
       aquatracking_thermometre:
         url: "https://aquatracking.example.com/api/device/measures"
         method: post
         headers:
           authorization: !secret aquatracking_thermometre
         content_type: "application/json"
         payload: "{{ {'measures': measures} | to_json }}"
     ```
  3. **L'automatisation dans l'interface** (Paramètres › Automatisations › Créer › ⋮ › Modifier en YAML) : elle choisit l'entité et le type, et reste modifiable dans l'interface. Les templates de `data:` sont rendus en types natifs : `value` part comme un nombre JSON. Pour envoyer plusieurs paramètres (hygromètre qui mesure aussi la température), on ajoute une ligne sous `measures`.
     ```yaml
     alias: "AquaTracking – Thermomètre"
     triggers:
       - trigger: state
         entity_id: sensor.thermometre_temperature
       - trigger: time_pattern
         minutes: "/5"
     conditions:
       - condition: template
         value_template: >
           {{ states('sensor.thermometre_temperature') | is_number
              and now() - states.sensor['thermometre_temperature'].last_reported < timedelta(minutes=30) }}
     actions:
       - action: rest_command.aquatracking_thermometre
         data:
           measures:
             - type: temperature
               value: "{{ states('sensor.thermometre_temperature') | float }}"
     ```
- Une commande par capteur plutôt qu'une seule avec le jeton en variable : `!secret` ne s'utilise pas dans un template, le jeton serait en clair dans chaque automatisation.
- Il explique pourquoi les deux déclencheurs : un changement d'état envoie aussitôt, l'envoi toutes les 5 minutes garde la tuile et la courbe à jour quand la valeur ne bouge pas. Plus d'un envoi par minute ne sert à rien : seul le dernier de la minute est gardé.
- Il explique la condition : l'envoi périodique n'a lieu que si la sonde a transmis une valeur dans les 30 dernières minutes (`last_reported`, mis à jour par Home Assistant à chaque valeur reçue, même identique), lu par `states.sensor['…']` : la forme pointée échoue sur un identifiant qui commence par un chiffre, comme beaucoup d'entités Zigbee. AquaTracking date une mesure à sa réception ([ADR 0010](../adr/0010-mesures-capteur-minute.md)) : sans cette condition, une sonde muette depuis des jours ferait renvoyer sa dernière valeur comme une mesure fraîche. Trente minutes laissent passer un rapport manqué d'une sonde qui rapporte toutes les 5 à 10 minutes, et coupent vite une sonde muette. Une intégration qui ne transmet une valeur qu'à son changement n'envoie alors qu'aux changements.
- Il prévient que le **réglage de rapport de la sonde** décide de la finesse des mesures, sans que rien ne le signale : une sonde Zigbee réglée par défaut à 1 °C de changement minimal et un rapport par heure (par exemple une SONOFF SNZB-02LD dans Zigbee2MQTT) fige la courbe d'un bac pendant des jours. Il conseille 0,1 °C et 5 minutes au plus entre deux rapports (Zigbee2MQTT : onglet Rapports de l'appareil, à valider pendant que la sonde est éveillée, juste après qu'elle a transmis ou remis sa pile).
- Il indique où lire le résultat d'un envoi : le dernier envoi sur cette page.

### Limitation de débit
Comme pour `/mcp` ([08](08-mcp.md#limitation-de-débit)), par `@adonisjs/limiter` (store existant), 429 avec `Retry-After` :
- `POST /api/device/measures` : **60 envois par minute par capteur** ;
- **30 échecs d'authentification par minute par IP** ; au-delà, l'IP est refusée avant la vérification du jeton. Seuls les échecs comptent par IP : plusieurs capteurs d'un même réseau envoient depuis la même adresse. Un échec est un jeton absent, mal formé ou inconnu ; le jeton d'un capteur **désactivé** reçoit 401 sans compter comme un échec.

### Journalisation
Chaque envoi est journalisé dans les logs JSON : capteur, vivarium, nombre de mesures enregistrées, ignorées et refusées avec leurs motifs, durée. **Jamais** les valeurs ni le jeton.

### Assistants ([08](08-mcp.md))
- `get_vivarium` ajoute les **capteurs** du vivarium : nom, état, date et résultat du dernier envoi avec ses motifs de refus, jamais le jeton. Chaque dernière valeur indique sa source (`manual` ou `device` et le nom du capteur), et la variation d'une valeur de capteur est celle sur 24 h.
- `get_series` compte les mesures de capteur, comme le graphe.
- `list_readings` et la date du dernier relevé de `list_vivariums` ne comptent que les relevés.
- `create_reading` et `update_reading` remplacent une mesure de capteur à la même minute, comme l'interface.
- Aucun outil ne crée, ne modifie, ne désactive ni ne supprime de capteur ou de mesure de capteur : un assistant ne supprime jamais rien.

## Données
`devices` (création, lecture, modification, suppression) et `device_access_tokens` ([data-model](../data-model.md#devices)) ; `measures` (création, remplacement et suppression des mesures de capteur, nouvelle colonne `device_id`) ; `tracked_measures`, `measure_types` (lecture) ; `vivariums` (lecture, relu sous verrou partagé dans la transaction d'un envoi pour revérifier `archived_at`) ; `users` (langue et fuseau du propriétaire, pour les messages de la réponse et `before_start`).

## Routes et pages
| Méthode | Route | Action | Page |
|---|---|---|---|
| POST | `/api/device/measures` | `device_api.store` | — (JSON) |
| GET | `/vivariums/:id/devices` | `devices.index` | `devices/index` |
| POST | `/vivariums/:id/devices` | `devices.store` | — |
| PATCH | `/vivariums/:id/devices/:deviceId` | `devices.update` | — |
| POST | `/vivariums/:id/devices/:deviceId/token` | `devices.regenerate_token` | — |
| POST | `/vivariums/:id/devices/:deviceId/disable` | `devices.disable` | — |
| POST | `/vivariums/:id/devices/:deviceId/enable` | `devices.enable` | — |
| DELETE | `/vivariums/:id/devices/:deviceId` | `devices.destroy` | — |
| DELETE | `/vivariums/:id/devices/:deviceId/measures` | `device_measures.destroy_period` | — |
| DELETE | `/vivariums/:id/device-measures/:measureId` | `device_measures.destroy` | — |

`:deviceId` et `:measureId` sont contraints au format UUID. Le nombre de mesures d'une période est envoyé par `devices.index` (rechargement partiel avec la période en paramètres). L'historique filtré par source reste `measures.index` ([06](06-measures.md)).

## Interface
- Textes dans `resources/lang/{fr,en}`, y compris les motifs de refus (`reason`) de la réponse de l'API et du dernier envoi.
- Libellés du glossaire : « capteur », « désactiver », « désactivé », « réactiver » (fr) ; « sensor », « disable », « disabled », « re-enable » (en).

## Critères d'acceptation

### Capteurs
- **SNS-1** Le propriétaire crée un capteur nommé : il apparaît actif dans la liste, « Jamais » en dernier envoi, et le jeton est affiché une seule fois (absent de la page rechargée et de la base, qui n'en garde que le hash).
- **SNS-2** Un nom vide, de plus de 100 caractères, ou déjà pris sur ce vivarium (casse ignorée, capteur désactivé compris) est refusé avec un message sur le champ ; le même nom est accepté sur un autre vivarium. Deux créations simultanées du même nom n'en créent qu'une ; l'autre reçoit le message sur le champ.
- **SNS-3** Désactiver un capteur fait répondre 401 à son jeton ; ses mesures restent et le désignent. Le réactiver donne un nouveau jeton, qui fonctionne, et l'ancien reste refusé. Deux réactivations ou régénérations simultanées laissent un seul jeton en base.
- **SNS-4** Régénérer le jeton d'un capteur actif fait refuser l'ancien (401) et accepter le nouveau. Régénérer le jeton d'un capteur désactivé est refusé avec une notification, et son jeton est inchangé.
- **SNS-5** Un capteur sans mesure peut être supprimé ; la suppression d'un capteur qui a des mesures est refusée, et rien n'est supprimé.
- **SNS-6** Un membre voit la liste des capteurs (nom, état, dernier envoi) sans jeton ni guide ; ses tentatives de création, renommage, régénération, désactivation, réactivation ou suppression sont refusées avec « Réservé au propriétaire du bac » et ne modifient rien. Un utilisateur ni propriétaire ni membre reçoit 404 sur toutes les routes des capteurs, et un `:deviceId` d'un autre vivarium répond 404.

### Envoi
- **SNS-7** Un envoi valide de température enregistre une mesure `source = device`, rattachée au capteur, à la minute de réception (secondes à zéro), avec la valeur arrondie à une décimale (`25.3456` → `25.3`) ; la réponse 200 la donne `stored`, et la tuile montre cette valeur.
- **SNS-8** Deux envois du même type dans la même minute ne laissent qu'une mesure, avec la valeur du second ; un envoi d'un second capteur sur la même minute la remplace aussi et la rattache à lui.
- **SNS-9** Sans jeton, avec un jeton inconnu ou celui d'un capteur désactivé : 401, rien n'est enregistré, aucun dernier envoi n'est modifié. Un envoi qui attend la désactivation de son capteur reçoit 401 de même.
- **SNS-10** Un envoi température + humidité sur un bac qui ne suit pas l'humidité enregistre la température, refuse l'humidité (`not_tracked`, message dans la langue du propriétaire), répond 200, et le dernier envoi du capteur est `partial` avec ce motif, affiché sur la page des capteurs. Si toutes les mesures sont refusées (hors bornes, non suivies) : 422, rien n'est enregistré, dernier envoi `rejected`.
- **SNS-11** Un JSON valide au format invalide (`measures` vide, plus de 20 entrées, type en double, code inconnu, valeur en chaîne) répond 422, n'enregistre rien et note `invalid_body` comme dernier envoi. Un JSON mal formé répond 400, n'enregistre rien et ne modifie pas le dernier envoi.
- **SNS-12** Un envoi sur un vivarium archivé répond 422 (`vivarium_archived`) sans rien enregistrer ; après désarchivage, le même jeton fonctionne. Un envoi qui attend la fin d'un archivage en cours est refusé de même.
- **SNS-13** Au-delà de 60 envois par minute d'un capteur : 429 avec `Retry-After`, sans traitement ni mise à jour du dernier envoi. Au-delà de 30 échecs d'authentification par minute d'une IP, cette IP reçoit 429 même avec un jeton valide. Les envois d'un capteur désactivé reçoivent 401 sans compter : plus de 30 par minute depuis une IP n'empêchent pas un autre capteur actif de cette IP d'envoyer.
- **SNS-14** L'envoi n'exige ni session ni jeton CSRF, et une session seule (sans jeton de capteur) ne permet pas d'envoyer.

### Relevés et capteurs
- **SNS-15** Un envoi de capteur sur une minute où le type a une mesure manuelle est `ignored` : la mesure manuelle reste inchangée, la réponse est 200, et le dernier envoi est `accepted`.
- **SNS-16** Un relevé (création, modification qui ajoute le type ou déplace le relevé, `create_reading`, `update_reading`) sur une minute où un capteur a envoyé le même type remplace la mesure du capteur sans conflit ; supprimer ou modifier un autre type de ce relevé ne touche pas les mesures de capteur de la minute. Modifier ou supprimer le « relevé » d'une minute qui n'a que des mesures de capteur répond 404 sans rien modifier. Un envoi de capteur sur la même minute et le même type, concurrent d'un relevé, ne fait jamais échouer le relevé : à la fin, la minute a la valeur manuelle.
- **SNS-17** L'historique par défaut et `list_readings` ne contiennent aucune mesure de capteur ; la date du dernier relevé de l'accueil et de `list_vivariums` ignore les mesures de capteur.

### Affichage
- **SNS-18** Une tuile dont la dernière valeur vient d'un capteur montre la variation par rapport à la dernière mesure prise entre 48 h et 24 h plus tôt, marquée « sur 24 h » ; sans mesure dans cette fenêtre (seulement plus récentes, ou plus anciennes que 48 h), aucune variation. `get_vivarium` renvoie la même variation et la source de chaque dernière valeur.
- **SNS-19** Avec plus de 100 mesures sur 30 jours, la mini-courbe d'une tuile reçoit des moyennes d'intervalles de 12 heures, au plus 100 points ; avec 100 mesures ou moins, les valeurs brutes. Le tableau de bord garde un nombre de requêtes constant.
- **SNS-20** L'état d'une tuile et les pastilles de l'accueil tiennent compte d'une dernière valeur de capteur hors limites.
- **SNS-28** Une tuile et les statistiques d'un graphe dont la dernière valeur vient d'un capteur reçoivent sa source et le nom du capteur, et la page rendue par le serveur montre une icône qui le nomme. Une dernière valeur manuelle n'a pas d'icône.

### Historique et suppression
- **SNS-21** L'historique filtré sur « Tous les capteurs » ou sur un capteur (désactivé compris) liste une ligne par mesure de capteur avec son nom, 50 par page, combinable avec le filtre par type ; le HTML rendu par le serveur montre la source choisie. Sans capteur, le filtre n'est pas proposé.
- **SNS-22** Un membre supprime une mesure de capteur depuis l'historique ; les autres mesures de la même minute (autre type, autre capteur, relevé) restent. Un `:measureId` d'une mesure manuelle ou d'un autre vivarium répond 404.
- **SNS-23** La suppression d'une période d'un capteur, éventuellement limitée à un paramètre, supprime exactement les mesures de ce capteur entre le début et la fin inclus, et le nombre annoncé avant confirmation est celui des mesures supprimées ; les relevés et les mesures des autres capteurs de la période restent. Un début après la fin est refusé.
- **SNS-24** Sur un vivarium archivé, la page des capteurs est consultable ; créer, renommer, réactiver, régénérer et supprimer des mesures sont refusés avec « bac archivé » ; désactiver et supprimer un capteur sans mesure sont acceptés.

### Guide et assistants
- **SNS-25** Le guide Home Assistant rendu pour le propriétaire contient l'URL `APP_URL` + `/api/device/measures` et les codes et unités des paramètres suivis ; la fenêtre affichée après la création contient en plus le jeton.
- **SNS-26** `get_vivarium` liste les capteurs du vivarium (nom, état, dernier envoi et motifs) sans aucun jeton ni hash ; aucun outil ne permet de créer, désactiver ou supprimer un capteur ou une mesure de capteur.
### Fuseaux et arrondi
- **SNS-27** Pour un propriétaire en `Pacific/Auckland` dont le bac est mis en service le 5 mars, un envoi reçu le 4 mars à `11:30Z` (5 mars 00:30 locale) est accepté, et un envoi reçu à `10:30Z` (4 mars 23:30 locale) sur un bac mis en service le 5 mars est refusé en entier (`before_start`). Une valeur de pH `14.004` est enregistrée `14` ; `14.005` est refusée (`out_of_bounds`).
