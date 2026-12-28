# 08 — Assistants : serveur MCP et applications connectées

## Objectif
Consulter ses bacs, saisir un relevé et tenir le journal ([13](13-log.md)) en parlant à son assistant IA (Claude, ChatGPT), depuis le web ou le téléphone : « quel est mon dernier KH ? », « ajoute un relevé pH 7,2 et KH 6 sur le bac du salon ».

## User stories
- En tant qu'utilisateur, je veux brancher mon assistant sur mon instance sans rien installer, en collant une URL.
- En tant qu'utilisateur, je veux choisir si mon assistant peut seulement lire mes bacs ou aussi saisir des relevés et des entrées du journal.
- En tant qu'utilisateur, je veux demander à mon assistant les dernières valeurs, les relevés passés ou l'évolution d'un paramètre.
- En tant qu'utilisateur, je veux dicter un relevé à mon assistant, ou lui faire compléter ou corriger un relevé.
- En tant qu'utilisateur, je veux voir quelles applications ont accès à mes bacs et couper l'accès de l'une d'elles.

## Règles métier

### Principe ([ADR 0008](../adr/0008-serveur-oauth-integre-cimd.md))
- L'instance expose un **serveur MCP** sur `/mcp` et sert elle-même de **serveur d'autorisation OAuth 2.1**. Un assistant s'y branche comme connecteur personnalisé (claude.ai, ChatGPT) à partir de l'URL `APP_URL` + `/mcp`.
- Un assistant agit **au nom d'un utilisateur, avec ses droits** : il ne voit que les vivariums de cet utilisateur et suit toutes les règles de l'interface (policies, archivage, validation). Il ne voit rien des autres utilisateurs, même si l'utilisateur est administrateur.
- Un assistant **ne supprime jamais rien** : ni relevé, ni mesure, ni entrée du journal, ni vivarium.
- Le serveur MCP est toujours actif : aucun accès n'existe sans le consentement d'un utilisateur connecté. Un administrateur qui veut le couper bloque `/mcp`, `/oauth/` et `/.well-known/oauth-*` au reverse proxy ([déploiement](../deployment.md#assistants-ia-mcp)).

### Découverte (métadonnées)
- `POST /mcp` sans jeton, ou avec un jeton invalide, expiré ou révoqué, répond **401** avec `WWW-Authenticate: Bearer resource_metadata="<APP_URL>/.well-known/oauth-protected-resource/mcp"`.
- Les métadonnées de la ressource protégée (RFC 9728), servies sur `/.well-known/oauth-protected-resource/mcp` et `/.well-known/oauth-protected-resource`, donnent :
  - `resource` : `APP_URL` + `/mcp` ;
  - `authorization_servers` : `[APP_URL]` ;
  - `scopes_supported` : `read`, `write` ;
  - `bearer_methods_supported` : `header`.
- Les métadonnées du serveur d'autorisation (RFC 8414), servies sur `/.well-known/oauth-authorization-server`, donnent :
  - `issuer` : `APP_URL`, exactement ;
  - `authorization_endpoint` et `token_endpoint` ;
  - `response_types_supported` : `code` ;
  - `grant_types_supported` : `authorization_code`, `refresh_token` ;
  - `code_challenge_methods_supported` : `S256` ;
  - `token_endpoint_auth_methods_supported` : `none` ;
  - `client_id_metadata_document_supported` : `true` ;
  - `authorization_response_iss_parameter_supported` : `true` ;
  - `scopes_supported` : `read`, `write`.
- Pas d'enregistrement dynamique (DCR, RFC 7591) ni de client pré-enregistré.

### Identification du client (CIMD)
- Le `client_id` est l'URL HTTPS d'un **document de métadonnées du client** (Client ID Metadata Document), par exemple `https://chatgpt.com/oauth/client.json`. Les clients sont **publics** : pas de secret, PKCE obligatoire.
- L'instance lit ce document à chaque demande d'autorisation, avec ces protections contre le SSRF :
  - URL en `https`, avec un chemin, sans identifiants ni fragment ;
  - l'hôte ne doit pas se résoudre vers une adresse de bouclage, privée, de lien local, unique locale ou non routable (IPv4 et IPv6), et la connexion se fait vers l'adresse vérifiée ;
  - pas de redirection suivie ;
  - délai de 5 secondes, corps de 10 Ko au plus, type JSON.
- Le document est refusé si :
  - son `client_id` n'est pas exactement l'URL lue ;
  - ses `redirect_uris` ne contiennent pas l'URL de retour demandée, à l'identique ; seule exception, une URL de retour en `http` sur `localhost`, `127.0.0.1` ou `[::1]` est comparée sans son port : un client local (Claude Code) déclare `http://localhost/callback` et écoute sur un port choisi à chaque connexion (RFC 8252, section 7.3).
- La méthode d'authentification que le document déclare (`token_endpoint_auth_method`) est ignorée : tout client est traité comme public, authentifié seulement par PKCE et son URL de retour. ChatGPT, par exemple, déclare `private_key_jwt` et accepte aussi `none`.
- Une URL de retour est en `https`, ou en `http` sur `localhost`, `127.0.0.1` ou `[::1]` (clients locaux), sans fragment ni identifiants, et fait au plus 2048 caractères.
- Une demande invalide affiche une **page d'erreur de l'instance** et ne redirige jamais vers l'URL de retour, même une fois le client établi : avec les documents de métadonnées, n'importe qui peut déclarer une URL de retour, et une redirection automatique ferait de l'instance un redirecteur ouvert (RFC 9700). Seules les réponses à un consentement (« Autoriser », « Refuser ») vont à l'URL de retour.

### Autorisation et consentement
- `GET /oauth/authorize` exige :
  - `response_type=code` ;
  - `client_id` et `redirect_uri` ;
  - `code_challenge` avec `code_challenge_method=S256` ;
  - `resource` égal à `APP_URL` + `/mcp` (RFC 8707) ;
  - `state`, facultatif, renvoyé tel quel s'il est fourni.
- `scope` est facultatif. Les valeurs acceptées sont `read` et `write`, et `write` implique `read`. Sans `scope`, c'est `read write`.
- Un utilisateur non connecté passe par la connexion habituelle ([02](02-auth-profile.md)), puis revient sur la demande avec tous ses paramètres.
- La **page de consentement** affiche :
  - le nom déclaré par le client (`client_name`, sinon le domaine) ;
  - le **domaine du `client_id`** (`claude.ai`, `chatgpt.com`), toujours, car le nom est choisi par le client ;
  - le domaine de l'URL de retour, s'il diffère ;
  - que l'accès porte sur **tous** les bacs de l'utilisateur, archivés compris, que les données consultées sont transmises à l'éditeur de l'assistant, et que l'accès expire après 90 jours sans usage. La description de chaque droit cite le journal : `read` le lit, `write` en crée et corrige les entrées ([13](13-log.md#ajouts-à-la-feature-08)), règle les plages cibles, le rythme et la péremption ([14](14-measure-schedule.md#ajouts-à-la-feature-08)), crée et modifie les tâches récurrentes et les entrées prévues, que `read` lit ([15](15-routine.md#ajouts-à-la-feature-08)), et crée et modifie les habitants et leurs mouvements, que `read` lit avec la population ([17](17-population.md#ajouts-à-la-feature-08)). `read` voit aussi les photos, masquées comprises, qu'aucun droit ne permet d'ajouter ni de modifier, sauf leur date, qui suit celle de l'entrée corrigée ([23](23-log-photos.md#assistants-08)) ;
  - les droits demandés : « Lecture seule » ou « Lecture et saisie ». Si le client demande `write`, l'utilisateur peut aussi n'accorder que la lecture ;
  - les boutons « Autoriser » et « Refuser ».
- **Autoriser** crée un code d'autorisation à usage unique, valable 5 minutes. L'instance redirige ensuite vers l'URL de retour avec `code`, `state` et `iss` (RFC 9207).
- **Refuser** redirige vers l'URL de retour avec `error=access_denied`, `state` et `iss`.
- Une demande invalide une fois le client et l'URL de retour établis affiche la page d'erreur avec l'erreur OAuth correspondante : `unsupported_response_type` (`response_type` autre que `code`), `invalid_request` (`code_challenge` absent ou méthode autre que `S256`, `state` de plus de 512 caractères), `invalid_target` (`resource` absent ou faux, RFC 8707), `invalid_scope` (`scope` inconnu).
- La page de consentement porte la demande dans son formulaire, **chiffrée** avec la clé de l'instance pour cet utilisateur et valable 10 minutes, plutôt que dans le cookie de session, que ses URL pourraient faire dépasser 4 Ko. Plusieurs demandes peuvent ainsi attendre en même temps, dans plusieurs onglets. La réponse de l'utilisateur renvoie cette demande chiffrée, sa décision et les droits choisis. Une demande illisible, expirée ou chiffrée pour un autre utilisateur affiche la page d'erreur de l'instance.

### Jetons
- `POST /oauth/token` accepte un corps `application/x-www-form-urlencoded`, sans cookie ni jeton CSRF. Il renvoie du JSON, avec `Cache-Control: no-store`.
- **`grant_type=authorization_code`** :
  - paramètres `code`, `code_verifier`, `client_id`, `redirect_uri` et `resource` ;
  - tout doit correspondre au code : même client, même URL de retour, vérifieur PKCE S256 valide, code ni expiré ni déjà utilisé, `resource` égal à `APP_URL` + `/mcp` ;
  - le code est supprimé à sa première présentation, réussie ou non ;
  - en cas de succès, l'application connectée de cet utilisateur pour ce client est **remplacée** : l'ancienne est supprimée avec ses jetons, la nouvelle est créée avec les droits accordés.
- **`grant_type=refresh_token`** :
  - paramètres `refresh_token`, `client_id` et `resource` ;
  - le jeton de rafraîchissement est **à usage unique** : chaque rafraîchissement en délivre un nouveau, et l'ancien n'est plus accepté ;
  - le nouveau jeton d'accès est créé avant que le jeton de rafraîchissement soit remplacé : si sa création échoue, l'ancien jeton de rafraîchissement reste valable ; de deux rafraîchissements simultanés avec le même jeton, un seul aboutit ;
  - le rafraîchissement est refusé si l'application connectée a expiré.
- Une réponse réussie contient :
  - un **jeton d'accès** valable **1 heure** ;
  - un **jeton de rafraîchissement** ;
  - `token_type: "Bearer"`, `expires_in` et `scope` (les droits accordés).
- Les erreurs suivent OAuth (`invalid_grant`, `invalid_request`, `invalid_target`, `unsupported_grant_type`), avec le statut 400.
- Un jeton d'accès n'est valable que pour `/mcp`. Il est refusé par toutes les autres routes, et une session ne donne pas accès à `/mcp`.

### Application connectée ([CONTEXT](../CONTEXT.md#assistants))
- Ses droits ne changent pas quand une version ajoute des données à ce que `read` couvre : elle les lit sans nouveau consentement, et les notes de version le disent ([23](23-log-photos.md#assistants-08)).
- Une seule par utilisateur et par client (`client_id`).
- Elle **expire après 90 jours sans usage** : ses jetons sont alors refusés et elle n'apparaît plus dans le profil. Elle est supprimée à la première tentative d'usage ou au premier affichage du profil qui la trouve expirée.
- Sa **dernière utilisation** est mise à jour à chaque appel de `/mcp` authentifié, au plus une fois par heure.
- Elle est supprimée, avec ses jetons :
  - quand l'utilisateur la **révoque** ;
  - quand il **réinitialise son mot de passe** ([02](02-auth-profile.md), comme les remember me tokens), avec ses codes d'autorisation en attente ;
  - quand son compte est supprimé (cascade).
- Changer son mot de passe depuis le profil ne la révoque pas.
- Un administrateur ne voit pas les applications connectées des autres utilisateurs.

### Profil : section « Applications connectées »
- Ajoutée à la page de profil ([02](02-auth-profile.md)). Sa description dit ce qu'un assistant peut faire : consulter les bacs, saisir des relevés, tenir le journal ([13](13-log.md#ajouts-à-la-feature-08)), la routine ([15](15-routine.md#ajouts-à-la-feature-08)) et la population ([17](17-population.md#ajouts-à-la-feature-08)), et voir les photos ([23](23-log-photos.md#assistants-08)).
- Elle affiche l'**URL du serveur MCP** (`APP_URL` + `/mcp`) avec un bouton de copie et une phrase qui explique où la coller (connecteur personnalisé de son assistant). Le pas à pas par assistant est dans la [doc de déploiement](../deployment.md#assistants-ia-mcp), pas dans l'application.
- Elle liste les applications connectées non expirées de l'utilisateur, de la plus récente à la plus ancienne. Pour chacune : nom et domaine du client, droits (« Lecture seule » / « Lecture et saisie »), date de connexion, dernière utilisation (« jamais » si aucune).
- **Révoquer** demande une confirmation, supprime l'application connectée et ses jetons, puis revient au profil avec un message. L'appel suivant de l'assistant reçoit un 401.
- Sans application connectée : un texte l'indique, sous l'URL.

### Serveur MCP
- Transport **Streamable HTTP sans état** (SDK TypeScript officiel v2, `@modelcontextprotocol/server`) :
  - une requête `POST /mcp` par message, sans abonnement (`subscriptions/listen` refusé). La réponse est en JSON pour la révision 2026-07-28, jamais un flux ouvert ; une requête de l'ancienne révision (sans `MCP-Protocol-Version` 2026-07-28) est servie sans état par le SDK, avec une réponse en flux SSE d'un seul message ;
  - le corps est transmis brut au SDK, sans passer par les transformations du bodyparser (espaces retirés, chaînes vides changées en `null`) ;
  - `GET /mcp` et `DELETE /mcp` répondent 405 ;
  - les versions du protocole acceptées sont celles que gère le SDK, y compris 2025-11-25 pour les assistants qui ne sont pas encore passés à 2026-07-28.
- Une requête avec un en-tête `Origin` différent de l'origine de `APP_URL` est refusée (403). Sans `Origin`, comme pour les appels de serveur à serveur, elle est acceptée.
- Le serveur se présente sous le nom `AquaTracking`, avec la version de `package.json`. Il n'expose que des **outils** : ni ressources ni prompts. Ses instructions, en anglais, présentent ce que l'instance suit : les paramètres des bacs et leur journal ([13](13-log.md#ajouts-à-la-feature-08)), ce qui est à mesurer ([14](14-measure-schedule.md#ajouts-à-la-feature-08)), la routine et les entrées prévues ([15](15-routine.md#ajouts-à-la-feature-08)), la population ([17](17-population.md#ajouts-à-la-feature-08)), et les photos ([23](23-log-photos.md#assistants-08)).
- La liste des outils dépend des droits : une application connectée en lecture seule ne voit pas les outils de saisie. Un appel à un outil de saisie sans le droit `write` est refusé par le SDK comme un outil inconnu.
- Les noms, descriptions et schémas des outils sont en anglais. Les **messages d'erreur** renvoyés à l'assistant (validation, règles métier) sont dans la **langue de l'utilisateur**, avec les mêmes textes que l'interface, chaque message de validation précédé du champ concerné (`values.ph: …`).
- Exception : un argument qui ne respecte pas le schéma de l'outil (type JSON inattendu, champ requis absent, valeur hors de l'énumération) et un outil inconnu sont refusés par le SDK avant l'outil, en anglais, comme une erreur de protocole ou d'outil : ces appels ne sont pas journalisés par l'application.
- Une erreur métier ou de validation est un résultat d'outil en erreur (`isError: true`) avec son message, pas une erreur du protocole. Un vivarium inexistant ou dont l'utilisateur n'est ni propriétaire ni membre ([11](11-sharing.md)) donne la même erreur « bac introuvable », comme les 404 de l'interface.

### Outils
Chaque outil passe par les mêmes validators, la même policy (`VivariumPolicy`) et les mêmes services que l'interface ([architecture](../architecture.md#règles)). Les instants sont renvoyés en ISO 8601 UTC et en heure locale de l'utilisateur. Chaque valeur porte le code de son type (`ph`, `kh`), son unité et son libellé dans la langue de l'utilisateur.

| Outil | Droit | Entrée | Résultat |
|---|---|---|---|
| `list_vivariums` | `read` | — | Fuseau de l'utilisateur et heure locale actuelle ; vivariums en service puis archivés (marqués comme tels) : identifiant, nom, type, type d'eau, climat, mise en service, date du dernier relevé ; propriétaire ou non et nom du propriétaire (ajouté par [11](11-sharing.md)) ; types à mesurer et périmés de chaque vivarium, en listes vides pour un vivarium archivé (ajoutés par [14](14-measure-schedule.md#assistants-08)) ; tâches et prévisions dues (`dueTasks`, ajoutées par [15](15-routine.md#assistants-08)) |
| `get_vivarium` | `read` | `vivariumId` | Le vivarium et ses mesures suivies dans l'ordre des tuiles : type, unité, décimales, bornes de plausibilité, dernière valeur, son instant et sa source, variation (comme les tuiles, [07](07-charts.md)), plage cible, limites d'alerte et état ([10](10-target-ranges.md)), rythme, péremption, échéance et niveau ([14](14-measure-schedule.md#assistants-08)) ; ses capteurs, sans jeton (ajoutés par [12](12-sensors.md#assistants-08)) |
| `list_readings` | `read` | `vivariumId`, `type` (facultatif), `from` et `to` (facultatifs, dates locales `YYYY-MM-DD` incluses), `page` (facultatif, défaut 1) | Les relevés (mesures manuelles seulement), du plus récent au plus ancien, 20 par page, avec seulement les mesures du type demandé et la `note` du relevé ([20](20-activity.md#assistants-08)), limités aux jours locaux de `from` à `to` ; nombre de pages |
| `get_series` | `read` | `vivariumId`, `type`, `range` (`24h`, `7d`, `30d`, `3m`, `6m`, `1y`, `all`) | La série calculée comme celle du graphe ([07](07-charts.md)), même plage et mêmes statistiques, mais avec ses valeurs brutes jusqu'à **200** mesures seulement, au-delà agrégée en **100** intervalles au plus (contre 500 pour un graphe affiché), le dernier intervalle s'arrêtant à la fin de la plage : valeurs brutes, ou intervalles agrégés (moyenne, min, max, nombre) ; plage cible et limites d'alerte de la mesure suivie ([10](10-target-ranges.md)) |
| `create_reading` | `write` | `vivariumId`, `measuredAt` (facultatif), `values` (code du type → nombre), `note` (facultatif) | Le relevé créé |
| `update_reading` | `write` | `vivariumId`, `measuredAt` (instant UTC du relevé, tel que renvoyé par `list_readings`), `newMeasuredAt` (facultatif), `values` (code du type → nombre), `note` (facultatif) | Le relevé modifié |
| `set_target_range` | `write` | `vivariumId`, `type`, au moins un des six champs `targetMin`, `targetMax`, `alertMin`, `alertMax` (nombre, ou `null` pour effacer), `measureEveryDays`, `staleAfterDays` (entier, ou `null` pour effacer) | La mesure suivie avec ses bornes, son état, ses durées, son échéance et son niveau. Ajouté par [10](10-target-ranges.md), étendu au rythme et à la péremption par [14](14-measure-schedule.md#assistants-08), qui en donnent les règles |
| `list_log_entries`, `list_log_suggestions`, `create_log_entry`, `update_log_entry` | `read` / `read` / `write` / `write` | Voir [13](13-log.md#assistants-08) | Entrées du journal et suggestions de saisie. Ajoutés par [13](13-log.md), qui en donne les règles ; le lien d'une entrée à une tâche récurrente ou une entrée prévue (`recurringTaskId`, `plannedEntryId`) est ajouté par [15](15-routine.md#assistants-08) |
| `list_inhabitants`, `create_inhabitant`, `update_inhabitant` | `read` / `write` / `write` | Voir [17](17-population.md#assistants-08) | Population. Ajoutés par [17](17-population.md), qui en donne les règles, avec la catégorie `inhabitants` de `create_log_entry` et le modèle des outils de la routine ; les habitants prévus (`planned`) et l'arrivée partielle sont ajoutés par [18](18-planned-inhabitants.md#assistants-08) |
| `list_recurring_tasks`, `list_planned_entries`, `list_agenda`, `create_recurring_task`, `update_recurring_task`, `create_planned_entry`, `update_planned_entry` | `read` / `read` / `read` / `write` / `write` / `write` / `write` | Voir [15](15-routine.md#assistants-08) | Routine, entrées prévues et agenda. Ajoutés par [15](15-routine.md), qui en donne les règles |
| `list_photos`, `get_photo` | `read` / `read` | Voir [23](23-log-photos.md#assistants-08) | Photos du bac, puis une image par appel : `get_photo` est le seul outil dont le résultat n'est pas que du texte. Ajoutés par [23](23-log-photos.md), qui en donne les règles, avec les photos des entrées du journal |

**Filtre par dates de `list_readings`** : `from` et `to` sont des jours locaux de l'utilisateur, inclus ; un jour local va de minuit à minuit dans son fuseau (23 à 25 heures aux changements d'heure). Une date mal formée, ou un `to` antérieur à `from`, est refusé avec un message dans sa langue.

**Saisie de la date** : `measuredAt` de `create_reading` et `newMeasuredAt` de `update_reading` sont une date et heure **locale sans décalage** (`2026-11-29T08:30`), interprétée dans le fuseau de l'utilisateur, comme le formulaire. Une valeur avec un décalage ou un `Z` est refusée. Sans `measuredAt`, `create_reading` prend maintenant.

**Note de relevé** : l'argument `note` de ces outils est ajouté par la [20](20-activity.md#assistants-08), qui en donne les règles.

**`create_reading`** suit toutes les règles d'un nouveau relevé ([06](06-measures.md)) :
- au moins une valeur ;
- types suivis seulement ;
- bornes de plausibilité et décimales du type ;
- pas dans le futur (au-delà de 5 minutes) ni avant la mise en service ;
- heure inexistante refusée, heure ambiguë ramenée à sa première occurrence ;
- troncature à la minute ;
- refus en entier si un type a déjà une mesure manuelle à cette minute ; une mesure de capteur du même type à cette minute est remplacée ([12](12-sensors.md)) ;
- refus sur un vivarium archivé ;
- `source = manual`.

Les valeurs sont des nombres JSON : pas de virgule décimale.

**`update_reading`** suit les règles de la modification d'un relevé ([06](06-measures.md)), sauf qu'**il ne retire rien** :
- une valeur fournie pour un type présent dans le relevé la remplace ;
- une valeur fournie pour un type absent l'ajoute (type suivi seulement) ;
- un type présent mais non fourni reste inchangé ;
- il n'existe aucun moyen de vider une valeur ;
- `newMeasuredAt` déplace tout le relevé (mêmes règles de date et de conflit que l'interface). Sans `newMeasuredAt`, l'instant est conservé ;
- au moins une valeur ou `newMeasuredAt` ;
- un relevé introuvable à `measuredAt` donne l'erreur « relevé introuvable » ;
- refus sur un vivarium archivé.

### Limitation de débit
Les limites passent par `@adonisjs/limiter` (store existant). Un dépassement répond **429** avec `Retry-After`.
- `GET /oauth/authorize`, qui lit le document du client : 20 requêtes par minute par IP ;
- `POST /oauth/token` : 20 requêtes par minute par IP ;
- `POST /mcp` : 60 requêtes par minute par application connectée, et 30 **échecs d'authentification** par minute par IP ; au-delà, l'IP est refusée avant même la vérification du jeton (vérifier un jeton écrit sa dernière utilisation, même quand son secret est faux). Seuls les échecs comptent par IP : les assistants de tous les utilisateurs d'une instance appellent depuis les mêmes adresses de leur éditeur.

### Journalisation
Chaque appel d'outil est journalisé dans les logs JSON de l'application. Chaque ligne contient :
- l'utilisateur, l'application connectée (identifiant et domaine du client) et l'outil ;
- le résultat (succès ou code d'erreur) et la durée ;
- **jamais** les valeurs saisies ni les jetons, ni le contenu d'une entrée du journal ([13](13-log.md#assistants-08)), ni la légende ou l'image d'une photo ([23](23-log-photos.md#assistants-08)).

Rien n'est conservé en base : un relevé saisi par un assistant ne garde pas son origine.

### Ajouts à la feature 02
- La réinitialisation du mot de passe supprime aussi les applications connectées de l'utilisateur et ses codes d'autorisation en attente (critère MCP-22).
- La page de profil reçoit la section « Applications connectées ».

## Données
- `connected_apps` (création à l'échange du code, remplacement, révocation, `last_used_at`, jeton de rafraîchissement) ;
- `oauth_authorization_codes` ;
- `auth_access_tokens` (access tokens d'Adonis, rattachés à l'application connectée) ;
- `rate_limits` via le limiter ;
- en lecture : `vivariums`, `measure_types` ;
- `tracked_measures` (lecture, et plages et durées modifiées par `set_target_range`, [10](10-target-ranges.md), [14](14-measure-schedule.md)) ;
- `measures` (création et modification, jamais suppression) ;
- `log_entries` (lecture, création et modification, jamais suppression, [13](13-log.md)).

Voir le [modèle de données](../data-model.md).

## Routes et pages
| Méthode | Route | Action | Page |
|---|---|---|---|
| GET | `/.well-known/oauth-protected-resource/mcp` et `/.well-known/oauth-protected-resource` | `oauth.protected_resource` et `oauth.protected_resource_root` | — (JSON) |
| GET | `/.well-known/oauth-authorization-server` | `oauth.authorization_server` | — (JSON) |
| GET | `/oauth/authorize` | `oauth_authorizations.show` | `oauth/authorize` (consentement) ou `oauth/error` |
| POST | `/oauth/authorize` | `oauth_authorizations.store` | — (redirection vers le client) |
| POST | `/oauth/token` | `oauth_tokens.store` | — (JSON) |
| POST | `/mcp` | `mcp.handle` (middleware `mcpAuth`) | — (JSON-RPC) |
| GET, DELETE | `/mcp` | `mcp.methodNotAllowed` (routes `mcp.get`, `mcp.delete`) | — (405) |
| DELETE | `/profile/connected-apps/:id` | `connected_apps.destroy` | — (retour au profil) |

`/oauth/token` et `/mcp` sont exclus de la protection CSRF : ils n'utilisent ni cookie ni session.

## Interface
- Page de consentement et page d'erreur OAuth, dans la mise en page des pages de connexion, utilisables au téléphone.
- Section du profil décrite plus haut.
- Textes dans `resources/lang/{fr,en}`, y compris les messages d'erreur renvoyés par les outils.

## Critères d'acceptation

### Découverte et autorisation
- **MCP-1** `POST /mcp` sans jeton répond 401 avec `WWW-Authenticate` qui pointe vers les métadonnées de la ressource protégée. Ces métadonnées et celles du serveur d'autorisation contiennent les champs de la spec : `resource` = `APP_URL/mcp`, `issuer` = `APP_URL`, `S256`, `none`, `client_id_metadata_document_supported: true`.
- **MCP-2** Une URL de retour `http://localhost:51234/callback` est acceptée pour un client qui déclare `http://localhost/callback`, mais pas `http://localhost:51234/other`, ni une URL HTTPS qui ne diffère que par le port. Une demande d'autorisation avec un `client_id` qui n'est pas une URL HTTPS, dont le document est introuvable, invalide, trop gros ou dont le `client_id` ne correspond pas, ou dont l'URL de retour n'est pas dans `redirect_uris`, affiche la page d'erreur de l'instance sans rediriger.
- **MCP-3** Un `client_id` dont l'hôte se résout vers une adresse de bouclage ou privée (`127.0.0.1`, `10.0.0.5`, `::1`) est refusé sans que l'instance s'y connecte. Une redirection HTTP du document n'est pas suivie.
- **MCP-4** Un utilisateur non connecté qui ouvre une demande d'autorisation passe par la connexion, puis voit le consentement de la même demande.
- **MCP-5** La page de consentement, rendue par le serveur (SSR), affiche le nom du client, le domaine de son `client_id`, les droits demandés, que l'accès porte sur tous les bacs et que les données consultées sont transmises à l'éditeur de l'assistant. Pour un client qui demande `read write`, l'utilisateur peut n'accorder que la lecture.
- **MCP-6** « Autoriser » redirige vers l'URL de retour avec `code`, le `state` reçu et `iss` = `APP_URL`. « Refuser » redirige avec `error=access_denied`, le `state` et `iss`, et ne crée ni code ni application connectée. Une réponse sans demande valide de l'utilisateur (illisible, expirée après 10 minutes, ou d'un autre utilisateur) est refusée.
- **MCP-7** Une demande sans `code_challenge`, avec `code_challenge_method=plain`, sans `resource` ou avec un autre `resource`, avec un `scope` inconnu, un `response_type` autre que `code` ou un `state` de plus de 512 caractères affiche la page d'erreur de l'instance avec l'erreur OAuth correspondante, sans rediriger vers l'URL de retour ni créer de code.

### Jetons
- **MCP-8** L'échange d'un code valide avec le bon `code_verifier` renvoie un jeton d'accès valable 1 heure, un jeton de rafraîchissement et les droits accordés, et crée l'application connectée.
- **MCP-9** L'échange est refusé (`invalid_grant`) avec un mauvais `code_verifier`, un autre `client_id`, une autre URL de retour, un code expiré (plus de 5 minutes) ou un code déjà présenté. Dans ce dernier cas, le second échange est refusé même si le premier a réussi.
- **MCP-10** Un rafraîchissement renvoie un nouveau jeton d'accès et un nouveau jeton de rafraîchissement. L'ancien jeton de rafraîchissement est ensuite refusé. Si la création du jeton d'accès échoue, l'ancien jeton de rafraîchissement reste valable.
- **MCP-11** Se reconnecter avec le même client remplace l'application connectée : les droits sont ceux du nouveau consentement, et les anciens jetons d'accès et de rafraîchissement sont refusés.
- **MCP-12** Un jeton d'accès expiré est refusé par `/mcp` (401). Un jeton d'accès est refusé par les routes de l'interface, et une session est refusée par `/mcp`.
- **MCP-13** Une application connectée inutilisée depuis plus de 90 jours n'apparaît plus dans le profil, et ses jetons (accès et rafraîchissement) sont refusés.

### Outils
- **MCP-14** Avec le droit `read` seul, la liste des outils ne contient ni `create_reading` ni `update_reading`, et les appeler est refusé sans rien créer. Avec `read write`, tous les outils sont listés (`set_target_range` : [TGT-18](10-target-ranges.md)).
- **MCP-15** `list_vivariums` renvoie les vivariums de l'utilisateur, archivés marqués, avec son fuseau et son heure locale, et aucun vivarium d'un autre utilisateur dont il n'est pas membre (vivariums partagés : SHR-14, [11](11-sharing.md)). Le résultat est le même pour un administrateur.
- **MCP-16** `get_vivarium`, `list_readings`, `get_series`, `create_reading` et `update_reading` sur le vivarium d'un autre utilisateur dont il n'est pas membre, ou sur un identifiant inexistant, renvoient la même erreur « bac introuvable » et ne modifient rien.
- **MCP-17** `get_vivarium` et `list_readings` renvoient les mêmes dernières valeurs, variations et relevés que le tableau de bord et Activité pour les mêmes données, `list_readings` par pages de 20 relevés. `get_series` renvoie les mêmes statistiques que le graphe, les valeurs brutes jusqu'à 200 mesures et au-delà au plus 100 intervalles, le dernier s'arrêtant à la fin de la plage. Tous les instants des outils sont donnés en UTC et en heure locale de l'utilisateur.
- **MCP-18** Pour un utilisateur en `Europe/Paris`, `create_reading` avec `measuredAt` = `2026-01-15T18:00:37` enregistre les mesures à `17:00:00Z`, avec `source = manual`. Une valeur hors bornes, un type non suivi, une date dans le futur ou avant la mise en service, une heure inexistante ou un type déjà mesuré à cette minute sont refusés avec un message en français, et aucune mesure n'est créée. Une `measuredAt` avec décalage (`+01:00` ou `Z`) est refusée.
- **MCP-19** `update_reading` remplace les valeurs fournies, ajoute les types absents, laisse intacts les types non fournis et déplace le relevé avec `newMeasuredAt`. Sans `newMeasuredAt`, l'instant est conservé, y compris pour un relevé situé dans la seconde occurrence d'une heure répétée. Il n'existe aucun moyen de retirer une valeur, et aucun outil ne supprime de relevé.
- **MCP-20** `create_reading` et `update_reading` sur un vivarium archivé sont refusés et ne créent ni ne modifient aucune mesure. Les outils de lecture fonctionnent sur un vivarium archivé.
- **MCP-21** Les messages d'erreur des outils sont dans la langue de l'utilisateur (`fr` et `en`).

### Profil et révocation
- **MCP-22** ([AUTH-10](02-auth-profile.md)) Une réinitialisation du mot de passe supprime les applications connectées de l'utilisateur et ses codes d'autorisation en attente, et leurs jetons et codes sont ensuite refusés. Un changement de mot de passe depuis le profil ne les supprime pas.
- **MCP-23** La section du profil, rendue par le serveur (SSR), affiche l'URL du serveur MCP et les applications connectées de l'utilisateur seul, avec leurs droits et leur dernière utilisation.
- **MCP-24** Révoquer une application connectée la supprime avec ses jetons : l'appel suivant à `/mcp` répond 401 et le rafraîchissement est refusé. Révoquer l'application connectée d'un autre utilisateur répond 404 et ne supprime rien.
- **MCP-25** Supprimer un utilisateur depuis l'administration supprime ses applications connectées, ses codes d'autorisation et ses jetons.
- **MCP-26** La dernière utilisation d'une application connectée est mise à jour par un appel à `/mcp`, au plus une fois par heure.

### Protection
- **MCP-27** Une requête `/mcp` avec un `Origin` étranger est refusée (403). `GET /mcp` et `DELETE /mcp` répondent 405.
- **MCP-28** Au-delà de 60 appels par minute, `/mcp` répond 429 avec `Retry-After` pour cette application connectée seulement. Au-delà de 30 échecs d'authentification par minute par IP, `/mcp` répond 429, avant même de vérifier le jeton ; les appels authentifiés ne comptent pas dans cette limite. Au-delà de 20 requêtes par minute par IP, `/oauth/token` et `/oauth/authorize` répondent 429 avec `Retry-After`.
- **MCP-29** Un appel d'outil écrit une ligne de log avec l'utilisateur, l'application connectée, l'outil et le résultat, sans les valeurs saisies ni le jeton.
- **MCP-30** Pour un utilisateur en `Europe/Paris`, `list_readings` avec `from` = `to` = `2025-10-26` (jour de 25 heures) renvoie les relevés de ce jour local, de 00:00 à 23:59 heure de Paris, et seulement eux ; `from` seul ou `to` seul borne d'un côté ; une date mal formée ou un `to` antérieur à `from` est refusé.
