# Modèle de données

PostgreSQL. Noms de tables et colonnes en `snake_case`, modèles Lucid en `camelCase`. Toutes les tables ont `created_at` et `updated_at` (`timestamptz`), sauf mention contraire.

## Conventions

- **Identifiants** : UUIDv7, générés côté application dans un hook `beforeCreate` commun aux modèles ([ADR 0002](adr/0002-postgresql-uuidv7.md)). Fonctionne quelle que soit la version de PostgreSQL. Exceptions : les tables gérées par une bibliothèque, `remember_me_tokens`, `auth_access_tokens`, `device_access_tokens` et `rate_limits` (voir plus bas).
- **Énumérations** : colonnes `text` avec contrainte `CHECK`, et l'énumération TypeScript correspondante dans le modèle. Ajouter une valeur = une migration qui modifie la contrainte.
- **Booléens** : `boolean not null default false` (jamais une chaîne).
- **Tokens** : seul le hash SHA-256 est stocké ; le token en clair n'existe que dans le lien.
- **Dates et heures** : instants stockés en `timestamptz` (absolus, indépendants du fuseau). Seules les dates « calendaires » sans heure (`started_on`, `taken_on`…) sont en `date`. Conversion vers et depuis le fuseau de l'utilisateur (`users.timezone`) uniquement à l'affichage et à la saisie.
- **Suppression** : physique, avec `on delete cascade` sur les données qui appartiennent à leur parent. **Pas de soft delete** (`deleted_at`) : il obligerait chaque requête à filtrer les lignes supprimées, compliquerait les contraintes d'unicité (un email supprimé bloque-t-il une invitation ?) et les cascades. Les besoins sont couverts autrement :
  - un vivarium ne se supprime pas, il s'**archive** ; il n'est supprimé qu'avec le compte de son propriétaire, pour ses membres aussi ;
  - les suppressions restantes (compte, relevé, mesure, entrée du journal, photo) demandent une confirmation ;
  - le filet de sécurité d'une instance auto-hébergée, ce sont ses **sauvegardes** ([architecture](architecture.md)).

## Schéma

```
users 1───* vivariums 1───* tracked_measures *───1 measure_types
  │              │  │                                │
  │              │  └─────* measures *───────────────┘
  │              │              *
  │              │              │ (device_id, mesures de capteur)
  │              ├────────* reading_notes
  │              ├────────* devices 1───* device_access_tokens
  │              ├────────* vivarium_members
  │              ├────────* photos (author_id vers users, log_entry_id vers log_entries)
  │              ├────────* log_entries *───┐ (author_id)
  │              │              *           │
  │              │              │ (recurring_task_id)
  │              ├────────* recurring_tasks │
  │              ├────────* planned_entries │
  │              └────────* inhabitants     │ (inhabitant_id, depuis log_entries,
  │                                         │  recurring_tasks et planned_entries)
  ├───────────────────────────────────────────┘
  ├───* vivarium_members (user_id)
  ├───* invitations (invited_by_id)
  ├───* password_reset_tokens
  ├───* remember_me_tokens
  ├───* oauth_authorization_codes
  └───* connected_apps 1───* auth_access_tokens
```

## Tables

### `users`
| Colonne | Type | Règles |
|---|---|---|
| `id` | uuid | PK |
| `first_name` | text | requis, 1–100 caractères |
| `last_name` | text | nullable, ≤ 100 caractères |
| `email` | text | requis, unique (insensible à la casse : stocké en minuscules) |
| `password` | text | hash (scrypt) |
| `is_admin` | boolean | défaut `false` |
| `locale` | text | requis, `CHECK in ('fr','en')`, défaut `en` |
| `timezone` | text | requis, nom de la liste des fuseaux (`app/catalog/timezones.ts` : `UTC` ou une zone géographique sous le nom que lui donne `zone.tab` de l'IANA à une exception près (`America/Coral_Harbour`, voir [spec 02](features/02-auth-profile.md#profil)), reconnu par PostgreSQL ; validé côté application), défaut `UTC` |
| `invited_by_id` | uuid | nullable, FK `users`, `on delete set null`. Qui a envoyé l'invitation utilisée ; vide pour le premier administrateur ou si l'invitant a été supprimé. Avec `created_at` (date d'inscription), c'est l'historique « qui a invité qui, et quand » |
| `last_seen_at` | timestamptz | nullable. Dernière activité : mise à jour par un middleware sur les requêtes authentifiées, au plus une fois par heure par utilisateur |

Règle d'intégrité applicative : il reste toujours au moins un utilisateur avec `is_admin = true`.

### `remember_me_tokens`
Table standard d'`@adonisjs/auth` (`tokenable_id` uuid → `users.id` en cascade, `hash` unique, `expires_at`). Exception à la convention des identifiants : sa clé `id` est un entier auto-incrémenté, car le fournisseur de tokens d'Adonis insère les lignes sans identifiant. Gérée par le fournisseur de tokens d'Adonis ; l'application n'y fait qu'une requête directe, la suppression des tokens d'un utilisateur (réinitialisation et changement de mot de passe). Exclue de la génération de `database/schema.ts`.

### `rate_limits`
Table gérée par `@adonisjs/limiter` (store database), créée par sa migration standard : une ligne par clé limitée (`key`, `points`, `expire`). Exception à la convention des identifiants : sa clé primaire est `key` (`varchar(255)`), au format imposé par `rate-limiter-flexible`, sans `id` ni `created_at`/`updated_at`. Contient aussi les clés qui comptent les blocages successifs pour le blocage progressif. Jamais lue ni écrite en dehors du limiter. Nettoyage des lignes expirées : assuré par la bibliothèque sous-jacente (`rate-limiter-flexible`, option `clearExpiredByTimeout` activée dans `config/limiter.ts`) : toutes les 5 minutes, suppression des lignes expirées depuis plus d'une heure. Exclue de la génération de `database/schema.ts` (aucun modèle).

### `invitations`
| Colonne | Type | Règles |
|---|---|---|
| `id` | uuid | PK |
| `email` | text | requis, unique, en minuscules |
| `token_hash` | text | unique |
| `expires_at` | timestamptz | création + 7 jours |
| `invited_by_id` | uuid | FK `users`, `on delete set null`, nullable. Administrateur qui a créé l'invitation ou l'a renouvelée en dernier |

Une invitation est supprimée quand elle est utilisée ou révoquée. La renouveler régénère le token, repousse `expires_at` et remplace `invited_by_id` par l'administrateur qui renouvelle.

### `password_reset_tokens`
| Colonne | Type | Règles |
|---|---|---|
| `id` | uuid | PK |
| `user_id` | uuid | FK `users` cascade |
| `token_hash` | text | unique |
| `expires_at` | timestamptz | création + 1 heure |

Au plus un token actif par utilisateur : en générer un supprime les précédents. Supprimé après usage.

### `connected_apps`
Application connectée d'un assistant ([08](features/08-mcp.md)).

| Colonne | Type | Règles |
|---|---|---|
| `id` | uuid | PK |
| `user_id` | uuid | FK `users` cascade |
| `client_id` | text | requis, URL HTTPS du document de métadonnées du client (CIMD), ≤ 2048 caractères |
| `client_name` | text | requis, ≤ 200 caractères : `client_name` du document, ou domaine du `client_id` à défaut. Copié au consentement, affiché dans le profil |
| `scopes` | text[] | requis, `CHECK (scopes = '{read}' or scopes = '{read,write}')` |
| `refresh_token_hash` | text | requis, unique. Haché du jeton de rafraîchissement en cours ; remplacé à chaque rafraîchissement (usage unique) |
| `last_used_at` | timestamptz | nullable. Dernier appel de `/mcp`, mis à jour au plus une fois par heure ; avec `created_at`, sert à l'expiration après 90 jours sans usage |

Unique (`user_id`, `client_id`) : une seule application connectée par utilisateur et par client. Une nouvelle autorisation du même client supprime l'ancienne ligne (et ses jetons, par cascade) avant d'insérer la nouvelle. Supprimée à la révocation, à la réinitialisation du mot de passe de l'utilisateur, avec le compte, ou quand elle est trouvée expirée.

### `oauth_authorization_codes`
| Colonne | Type | Règles |
|---|---|---|
| `id` | uuid | PK |
| `user_id` | uuid | FK `users` cascade |
| `token_hash` | text | unique |
| `client_id` | text | requis, ≤ 2048 caractères, comme `connected_apps.client_id` |
| `client_name` | text | requis, ≤ 200 caractères, comme `connected_apps.client_name` |
| `redirect_uri` | text | requis, URL de retour exacte de la demande |
| `code_challenge` | text | requis, défi PKCE S256 |
| `scopes` | text[] | requis, même contrainte que `connected_apps.scopes` |
| `expires_at` | timestamptz | création + 5 minutes |

Supprimé à sa première présentation à `/oauth/token`, que l'échange réussisse ou non, et à la réinitialisation du mot de passe de l'utilisateur. Les codes expirés de l'utilisateur sont supprimés à chaque nouveau code. L'application connectée n'est créée qu'à l'échange du code : un consentement sans échange ne laisse qu'un code, qui expire.

### `auth_access_tokens`
Table standard des access tokens d'`@adonisjs/auth`, utilisée avec `ConnectedApp` comme modèle « tokenable » ([ADR 0008](adr/0008-serveur-oauth-integre-cimd.md)) : `tokenable_id` uuid → `connected_apps.id` en cascade, `hash` unique, `abilities` (droits de l'application connectée), `expires_at` (création + 1 heure), `last_used_at`. Comme `remember_me_tokens`, sa clé `id` est un entier auto-incrémenté et elle est exclue de la génération de `database/schema.ts`. Les jetons expirés de l'application connectée sont supprimés à chaque nouveau jeton.

### `vivariums`
| Colonne | Type | Règles |
|---|---|---|
| `id` | uuid | PK |
| `user_id` | uuid | FK `users` cascade, indexé |
| `kind` | text | `CHECK in ('aquarium','terrarium','paludarium')`, non modifiable |
| `name` | text | requis, 1–100 caractères |
| `description` | text | nullable, ≤ 2000 caractères |
| `water_type` | text | nullable, `CHECK in ('fresh','brackish','salt')` |
| `climate` | text | nullable, `CHECK in ('tropical','desert','temperate')` |
| `length_cm`, `width_cm`, `height_cm` | integer | nullables, 1–1000 |
| `volume_liters` | numeric(7,1) | nullable, > 0 et ≤ 999 999,9 (limite du type), une décimale au plus |
| `started_on` | date | requis, pas dans le futur |
| `archived_at` | timestamptz | nullable |

Contrainte `CHECK` de cohérence du profil :
- `aquarium` : `water_type` non nul, `climate` nul ;
- `terrarium` : `water_type` nul, `climate` non nul ;
- `paludarium` : les deux non nuls.

### `devices`
Capteurs d'un vivarium ([12](features/12-sensors.md)).

| Colonne | Type | Règles |
|---|---|---|
| `id` | uuid | PK |
| `vivarium_id` | uuid | FK `vivariums` cascade |
| `name` | text | requis, ≤ 100 caractères |
| `disabled_at` | timestamptz | nullable. Renseigné : capteur désactivé, son jeton gardé mais refusé |
| `last_sent_at` | timestamptz | nullable. Dernier envoi authentifié et traité, refusé compris |
| `last_status` | text | nullable, `CHECK in ('accepted','partial','rejected')`, renseigné avec `last_sent_at` |
| `last_rejections` | jsonb | nullable. Motifs de refus du dernier envoi : liste de `{ type, reason }` (`reason` parmi les codes de la spec 12 ; `type` absent pour un motif qui vaut pour tout l'envoi). Codes et non messages : ils sont traduits dans la langue de celui qui regarde |

Unique (`vivarium_id`, `lower(name)`) : un nom par vivarium, casse ignorée, capteurs désactivés compris ; l'index sert aussi à lister les capteurs d'un vivarium. Ne change jamais de `vivarium_id`. Supprimé seulement s'il n'a aucune mesure (contrôle applicatif, garanti par la clé étrangère de `measures.device_id`), et avec son vivarium.

### `device_access_tokens`
Table d'access tokens d'`@adonisjs/auth`, même structure que `auth_access_tokens`, avec `Device` comme modèle « tokenable » ([ADR 0008](adr/0008-serveur-oauth-integre-cimd.md)) : `tokenable_id` uuid → `devices.id` en cascade, `hash` unique, `abilities`, `expires_at` toujours vide (pas d'expiration), `last_used_at`. Une table à part, pour que la clé étrangère désigne `devices` et non `connected_apps`. Au plus un jeton par capteur : **unique** (`tokenable_id`), et réactiver ou régénérer remplacent l'existant dans une transaction qui verrouille la ligne du capteur (`FOR UPDATE`). Désactiver **garde** le jeton : il est refusé parce que le capteur est désactivé, sans compter comme un échec d'authentification par IP ([12](features/12-sensors.md#limitation-de-débit)). Comme `auth_access_tokens`, clé `id` entière auto-incrémentée, exclue de la génération de `database/schema.ts`.

### `vivarium_members`
Membres d'un vivarium partagé ([11](features/11-sharing.md)). Le propriétaire reste `vivariums.user_id` : il n'a pas de ligne ici.

| Colonne | Type | Règles |
|---|---|---|
| `id` | uuid | PK |
| `vivarium_id` | uuid | FK `vivariums` cascade |
| `user_id` | uuid | FK `users` cascade, indexé |

Unique (`vivarium_id`, `user_id`) : un utilisateur est membre une seule fois d'un vivarium ; l'index sert aussi à lister les membres d'un vivarium et à vérifier l'appartenance. Index (`user_id`) : les vivariums partagés avec un utilisateur (accueil, `list_vivariums`). `created_at` est la date à laquelle l'utilisateur est devenu membre. Règle d'intégrité applicative : `user_id` n'est jamais le propriétaire du vivarium. Supprimée quand le propriétaire retire le membre, quand le membre quitte le vivarium, et avec le compte du membre ou le vivarium.

### `measure_types`
Données de référence, **écrites uniquement par le seeder du catalogue**. Pas de `timestamps`.

| Colonne | Type | Règles |
|---|---|---|
| `id` | uuid | PK |
| `code` | text | unique, stable (`temperature`, `ph`, `no2`…) |
| `unit` | text | requis, ex. `°C`, `mg/L` ; chaîne vide pour le pH et la densité |
| `decimals` | smallint | `CHECK` 0–3. Précision **maximale** de saisie et d'affichage, pas un arrondi de stockage |
| `position` | smallint | ordre d'affichage dans le catalogue |

Le libellé vient de l'i18n (`measure_types.<code>`). Les bornes de plausibilité et les profils par défaut restent dans le code du catalogue : ce sont des règles, pas des données. Un type abandonné reste dans le catalogue avec `retired: true` et sa ligne reste en base ; aucune entrée n'est jamais retirée du code ([ADR 0005](adr/0005-catalogue-types-de-mesure-fixe.md)).

### `tracked_measures`
| Colonne | Type | Règles |
|---|---|---|
| `id` | uuid | PK |
| `vivarium_id` | uuid | FK `vivariums` cascade |
| `measure_type_id` | uuid | FK `measure_types` restrict |
| `position` | smallint | ordre des tuiles et des champs du relevé |
| `target_min`, `target_max` | numeric(10,3) | nullable. Plage cible ([10](features/10-target-ranges.md)) ; dans les bornes de plausibilité et les décimales du type (contrôle applicatif) |
| `alert_min`, `alert_max` | numeric(10,3) | nullable. Limites d'alerte, mêmes contrôles |
| `measure_every_days` | smallint | nullable. Rythme, en jours ([14](features/14-measure-schedule.md)) ; `CHECK` entre 1 et 365 |
| `stale_after_days` | smallint | nullable. Péremption, en jours ; `CHECK` entre 1 et 365 |

Unique (`vivarium_id`, `measure_type_id`).

`CHECK` d'ordre sur chaque paire de bornes renseignées : `alert_min ≤ target_min ≤ target_max ≤ alert_max`, égalité comprise (six contraintes de la forme `a IS NULL OR b IS NULL OR a <= b`, pour qu'une borne absente au milieu n'empêche pas de comparer les autres). Les bornes ne sont pas versionnées : seule la plage actuelle existe.

`CHECK (measure_every_days IS NULL OR stale_after_days IS NULL OR measure_every_days <= stale_after_days)` : le rythme ne dépasse pas la péremption. L'échéance et le niveau d'une mesure suivie ne sont pas stockés : ils se calculent à la lecture depuis l'instant de sa dernière mesure. La migration qui crée ces deux colonnes les remplit, pour les lignes existantes, avec les durées par défaut du catalogue telles qu'elles sont à cette date, écrites dans la migration.

### `measures`
| Colonne | Type | Règles |
|---|---|---|
| `id` | uuid | PK |
| `vivarium_id` | uuid | FK `vivariums` cascade |
| `measure_type_id` | uuid | FK `measure_types` restrict |
| `value` | numeric(10,3) | requis, dans les bornes de plausibilité du type |
| `measured_at` | timestamptz | requis |
| `source` | text | `CHECK in ('manual','device')`, défaut `manual`. `manual` : saisie d'un relevé ; `device` : envoyée par un capteur ([12](features/12-sensors.md)) |
| `device_id` | uuid | nullable, FK `devices` (`NO ACTION`, pas `RESTRICT` : la suppression d'un vivarium supprime ses mesures et ses capteurs dans la même instruction). `CHECK ((source = 'device') = (device_id IS NOT NULL))` |

Index **unique** (`vivarium_id`, `measure_type_id`, `measured_at`) : interdit deux mesures du même type au même instant sur un vivarium, **toutes sources confondues** ([ADR 0010](adr/0010-mesures-capteur-minute.md)), et sert à la dernière valeur, à Activité filtrée et aux graphes (PostgreSQL le parcourt aussi en ordre décroissant). Toutes les mesures ont un `measured_at` tronqué à la minute.

Index (`vivarium_id`, `measured_at`) : sert aux lectures de toutes les mesures d'un vivarium par date, sans filtre de type (plus ancienne mesure, mesures de tous les capteurs dans Activité).

Index partiel (`vivarium_id`, `measured_at`) `WHERE source = 'manual'` : relevés d'Activité et date du dernier relevé, sans parcourir les mesures de capteur, bien plus nombreuses.

Index partiel (`vivarium_id`, `measure_type_id`, `measured_at`) `WHERE source = 'manual'` : relevés d'Activité filtrés par type, leur comptage et les types proposés au filtre, pour la même raison.

Index (`device_id`, `measured_at`) : mesures d'un capteur dans Activité et suppression d'une période ; vérifie aussi vite qu'un capteur n'a aucune mesure.

Une mesure peut exister pour un type qui n'est plus suivi : Activité la montre toujours.

### `reading_notes`
Notes des relevés ([20](features/20-activity.md#note-dun-relevé), [ADR 0018](adr/0018-note-de-releve-hors-du-journal.md)).

| Colonne | Type | Règles |
|---|---|---|
| `id` | uuid | PK |
| `vivarium_id` | uuid | FK `vivariums` cascade |
| `measured_at` | timestamptz | requis, tronqué à la minute. Instant du relevé |
| `note` | text | requis, `CHECK` 1 à 2000 caractères, sans espace de début ni de fin |

Unique (`vivarium_id`, `measured_at`) : une note par relevé. Règle d'intégrité applicative : une note existe seulement avec au moins une mesure manuelle du vivarium au même instant ; `ReadingService` l'écrit, la déplace et la supprime dans la transaction du relevé. Créer, modifier ou supprimer un relevé verrouille d'abord la ligne du vivarium en écriture (et non plus en partage) : sans cela, deux relevés simultanés à la même minute ne verraient pas la note l'un de l'autre.

### `log_entries`
Entrées du journal ([13](features/13-log.md), [ADR 0011](adr/0011-entree-journal-table-unique.md)).

| Colonne | Type | Règles |
|---|---|---|
| `id` | uuid | PK |
| `vivarium_id` | uuid | FK `vivariums` cascade |
| `author_id` | uuid | nullable, FK `users`, `on delete set null`. Utilisateur qui a créé l'entrée, jamais modifié ; vide si son compte est supprimé |
| `category` | text | requis, `CHECK in ('water_change','top_off','product','maintenance','pruning','note','inhabitants')` |
| `occurred_at` | timestamptz | requis, tronqué à la minute |
| `volume_liters` | numeric(8,2) | nullable, `CHECK` > 0 ; ≤ 999 999,99 (limite du type). Volume d'un changement d'eau ou d'une compensation d'évaporation |
| `product_name` | text | nullable, `CHECK` 1 à 100 caractères, sans espace de début ni de fin. Produit ajouté |
| `task` | text | nullable, `CHECK` 1 à 100 caractères, sans espace de début ni de fin. Tâche d'un entretien |
| `dose` | numeric(7,2) | nullable, `CHECK` > 0 ; ≤ 99 999,99 (limite du type) |
| `dose_unit` | text | nullable, `CHECK in ('ml','l','g','mg','drop','tablet','scoop','pump')` |
| `comment` | text | nullable, `CHECK` 1 à 2000 caractères, sans espace de début ni de fin : un commentaire vide est `NULL` |
| `inhabitant_id` | uuid | nullable. Habitant d'une entrée « habitants » ([17](features/17-population.md), [ADR 0015](adr/0015-population-calculee-depuis-le-journal.md)). Clé étrangère composée (`inhabitant_id`, `vivarium_id`) vers l'unique (`id`, `vivarium_id`) de `inhabitants`, `on delete no action` : l'habitant est du vivarium de l'entrée, et ne se supprime pas tant qu'une entrée le désigne |
| `movement` | text | nullable, `CHECK in ('arrival','birth','death','removal','census')` |
| `quantity` | integer | nullable, `CHECK` 0 à 99 999. Nombre d'individus du mouvement |
| `recurring_task_id` | uuid | nullable. Tâche récurrente que l'entrée réalise ([15](features/15-routine.md), [ADR 0013](adr/0013-routine-lien-explicite-recurrence-structuree.md)). Clé étrangère composée (`recurring_task_id`, `vivarium_id`, `category`) vers l'unique (`id`, `vivarium_id`, `category`) de `recurring_tasks`, `on delete set null (recurring_task_id)` : une entrée liée est du vivarium et de la catégorie de sa tâche |

Contraintes `CHECK` de cohérence avec la catégorie :
- `volume_liters` nul hors de `water_change` et `top_off`, non nul pour `water_change` ;
- `product_name` non nul si et seulement si `category = 'product'` ;
- `dose` et `dose_unit` nuls hors de `product`, et nuls ou non nuls ensemble (`(dose IS NULL) = (dose_unit IS NULL)`) ;
- `task` non nul si et seulement si `category = 'maintenance'` ;
- `comment` non nul pour `note` ;
- `inhabitant_id` et `movement` non nuls si et seulement si `category = 'inhabitants'` ; `quantity` nul hors de `inhabitants`, non nul pour `arrival` et `census`, et ≥ 1 hors de `census`.

Qu'un nombre soit requis pour un habitant compté, qu'une naissance soit refusée pour la flore et que le nombre ne devienne jamais négatif sont des contrôles applicatifs : ils dépendent de l'habitant et de ses autres entrées ([17](features/17-population.md#nombre-adr-0015)).

Le nombre de décimales (deux pour le volume et la dose) est un contrôle applicatif : la base arrondirait en silence. Le refus d'un `water_change` ou d'un `top_off` sur un terrarium est aussi un contrôle applicatif (il dépend du vivarium). Pas de contrainte d'unicité : plusieurs entrées peuvent avoir le même instant.

Unique (`id`, `vivarium_id`) : cible de la clé étrangère composée de `photos`. Index (`vivarium_id`, `occurred_at`) : journal d'Activité et plus ancienne entrée. Index (`vivarium_id`, `category`, `occurred_at`) : journal filtré. Index (`author_id`) : mise à `NULL` à la suppression d'un compte. Index (`recurring_task_id`, `occurred_at`) : dernière entrée liée d'une tâche récurrente, et mise à `NULL` à sa suppression. Index (`inhabitant_id`, `occurred_at`, `id`) : entrées d'un habitant dans l'ordre du calcul du nombre, et refus de la suppression d'un habitant désigné.

### `recurring_tasks`
Tâches récurrentes de la routine ([15](features/15-routine.md), [ADR 0013](adr/0013-routine-lien-explicite-recurrence-structuree.md)).

| Colonne | Type | Règles |
|---|---|---|
| `id` | uuid | PK |
| `vivarium_id` | uuid | FK `vivariums` cascade |
| `category` | text | requis, même `CHECK` que `log_entries.category`. Jamais modifiée |
| `volume_liters`, `product_name`, `task`, `dose`, `dose_unit`, `comment`, `movement`, `quantity` | | mêmes types et mêmes `CHECK` de valeur que dans `log_entries` |
| `inhabitant_id` | uuid | nullable. Clé étrangère composée (`inhabitant_id`, `vivarium_id`) vers `inhabitants`, `on delete no action`, comme dans `log_entries` |
| `instructions` | text | nullable, `CHECK` 1 à 2000 caractères, sans espace de début ni de fin, comme `comment`. Consignes, jamais copiées dans l'entrée du journal |
| `frequency` | text | requis, `CHECK in ('day','week','month')` |
| `interval` | smallint | requis, `CHECK` ≥ 1, et ≤ 365 pour `day`, ≤ 52 pour `week`, ≤ 12 pour `month` |
| `weekdays` | smallint[] | nullable. Jours ISO (1 = lundi … 7 = dimanche), `CHECK weekdays <@ '{1,2,3,4,5,6,7}'`. Au moins un jour pour `week` ; exactement un avec `month_week` ; `NULL` sinon |
| `month_day` | smallint | nullable, `CHECK` 1 à 31 |
| `month_week` | smallint | nullable, `CHECK in (1,2,3,4,-1)` (−1 = dernier) |
| `starts_on` | date | requis. Date de début : les dates de la récurrence s'alignent dessus |
| `ends_on` | date | nullable, `CHECK ends_on >= starts_on`. Date de fin, comprise |

Contraintes `CHECK` de forme :
- `day` : `weekdays`, `month_day` et `month_week` nuls ;
- `week` : `weekdays` non nul et non vide, `month_day` et `month_week` nuls ;
- `month` : soit `month_day` non nul, `month_week` et `weekdays` nuls ; soit `month_week` non nul, `weekdays` d'un seul jour, `month_day` nul.

Contraintes `CHECK` de cohérence avec la catégorie : celles de `log_entries`, **sans** les obligations (`volume_liters` d'un `water_change`, `product_name` d'un `product`, `task` d'un `maintenance`, `inhabitant_id` et `movement` d'un `inhabitants`, `quantity` d'un `arrival` ou d'un `census`) : chaque colonne reste interdite hors de ses catégories, la dose et l'unité vont ensemble, le commentaire est requis pour `note`, et `quantity` demande un `movement` (≥ 1 hors de `census`). Le refus d'un `water_change` ou d'un `top_off` sur un terrarium est un contrôle applicatif. Les doublons de jours dans `weekdays` sont refusés par l'application, qui enregistre les jours triés.

Unique (`id`, `vivarium_id`, `category`) : cible de la clé étrangère composée de `log_entries`. Index (`vivarium_id`).

L'échéance n'est pas stockée : elle se calcule depuis la récurrence, les dates de début et de fin et la dernière entrée liée. Qu'une date nouvelle ne soit pas passée est un contrôle applicatif (il dépend du fuseau).

### `planned_entries`
Entrées prévues ([15](features/15-routine.md)).

| Colonne | Type | Règles |
|---|---|---|
| `id` | uuid | PK |
| `vivarium_id` | uuid | FK `vivariums` cascade |
| `category` | text | requis, même `CHECK` que `log_entries.category` |
| `volume_liters`, `product_name`, `task`, `dose`, `dose_unit`, `comment`, `movement`, `quantity` | | mêmes types et mêmes `CHECK` de valeur que dans `log_entries` |
| `inhabitant_id` | uuid | nullable, comme `recurring_tasks.inhabitant_id` |
| `instructions` | text | nullable, comme `recurring_tasks.instructions` |
| `due_on` | date | nullable. Date prévue, dans le fuseau de l'utilisateur ; vide = sans date |

Contraintes `CHECK` de cohérence avec la catégorie : celles de `recurring_tasks`. Index (`inhabitant_id`) sur les deux tables : refus de la suppression d'un habitant désigné. Qu'une date nouvelle ne soit pas passée est un contrôle applicatif (il dépend du fuseau). Index (`vivarium_id`, `due_on`).

Réalisée, une entrée prévue est supprimée dans la transaction qui crée l'entrée du journal ; aucune colonne ne relie les deux. Exception, l'**arrivée partielle** ([18](features/18-planned-inhabitants.md#arrivée-partielle)) : une arrivée prévue avec un nombre, réalisée par une arrivée moins nombreuse, garde sa ligne et son `quantity` devient la différence, relue sous le verrou de la prévision.

### `inhabitants`
Habitants d'un vivarium ([17](features/17-population.md), [ADR 0015](adr/0015-population-calculee-depuis-le-journal.md)).

| Colonne | Type | Règles |
|---|---|---|
| `id` | uuid | PK |
| `vivarium_id` | uuid | FK `vivariums` cascade |
| `species` | text | requis, `CHECK` 1 à 100 caractères, sans espace de début ni de fin. Espèce, nom courant |
| `scientific_name` | text | nullable, `CHECK` 1 à 150 caractères, sans espace de début ni de fin |
| `name` | text | nullable, `CHECK` 1 à 50 caractères, sans espace de début ni de fin |
| `kind` | text | requis, `CHECK in ('fauna','flora')`. Jamais modifié |
| `counted` | boolean | `not null default true` |

Unique (`id`, `vivarium_id`) : cible des clés étrangères composées de `log_entries`, `recurring_tasks` et `planned_entries`. Unique (`vivarium_id`, `lower(coalesce(name, species))`) : deux habitants d'un vivarium n'ont pas le même nom affiché ; un ajout simultané qui passe le contrôle du champ est refusé par cet index, avec le même message.

Le nombre d'individus n'est pas stocké : il se calcule depuis les entrées « habitants » de `log_entries`. L'état **prévu** ne l'est pas non plus ([18](features/18-planned-inhabitants.md), [ADR 0016](adr/0016-habitant-prevu-fiche-des-la-prevision.md)) : un habitant sans entrée est prévu quand une ligne de `planned_entries` de mouvement `arrival` ou `birth` le désigne, ancien sinon. Un renoncement à une arrivée ou naissance prévue qui laisse un habitant sans entrée et que plus rien ne désigne supprime sa ligne, sous verrou `FOR UPDATE`, pris après le bac et la prévision ; une écriture qui désigne l'habitant au même moment verrouille d'abord sa ligne (`FOR NO KEY UPDATE` pour une entrée du journal, ci-dessous ; `FOR KEY SHARE` pour une tâche ou une prévision) : elle attend ce verrou, ne trouve plus la ligne et répond « habitant introuvable », sans atteindre la clé étrangère. Les écritures qui vérifient le nombre verrouillent la ligne de l'habitant en `FOR NO KEY UPDATE`, après le bac (`FOR SHARE`) et la tâche ou la prévision réalisée, avant l'entrée : ce verrou ne bloque pas le `FOR KEY SHARE` que posent les clés étrangères d'une tâche ou d'une prévision modifiée, et l'ordre fixe évite l'interblocage avec la routine. La suppression d'un vivarium supprime ses habitants et ses entrées dans la même instruction : les clés étrangères `no action`, vérifiées à la fin de l'instruction, ne la bloquent pas.

### `photos`
Photos d'un vivarium ([22](features/22-gallery.md), [ADR 0019](adr/0019-photos-table-unique-couverture-et-cadrage.md)).

| Colonne | Type | Règles |
|---|---|---|
| `id` | uuid | PK. Donne aussi le nom des fichiers sur le disque Drive `vivariums` : `<vivarium_id>/<id>.webp` et `<vivarium_id>/<id>-thumbnail.webp` |
| `vivarium_id` | uuid | FK `vivariums` cascade |
| `author_id` | uuid | nullable, FK `users`, `on delete set null`. Qui l'a envoyée ; vide si son compte est supprimé. Jamais modifié |
| `taken_on` | date | requis. Date de prise de vue, pas dans le futur ; pour une photo jointe, le jour de son entrée, écrit par l'application ([23](features/23-log-photos.md#date)) |
| `log_entry_id` | uuid | nullable. Entrée du journal à laquelle la photo est jointe ([23](features/23-log-photos.md)). Clé étrangère composée (`log_entry_id`, `vivarium_id`) vers l'unique (`id`, `vivarium_id`) de `log_entries`, `on delete set null (log_entry_id)` : l'entrée est du vivarium de la photo |
| `caption` | text | nullable, `CHECK` 1 à 500 caractères |
| `in_gallery` | boolean | `not null default false` ; renseigné à vrai par l'ajout depuis Photos, selon le choix de l'utilisateur pour une photo jointe. Faux : photo masquée |
| `is_cover` | boolean | `not null default false` |
| `framing_x`, `framing_y` | double precision | nullables, `CHECK` de 0 à 1. Centre du cadrage ([21](features/21-tank-shape-and-framing.md#données)), en fractions de la largeur et de la hauteur de la photo |
| `framing_height` | double precision | nullable, `CHECK` > 0 et ≤ 1. Hauteur du cadre, en fraction de celle de la photo ; sa largeur se déduit de la forme de la cuve |
| `framing_photo_ratio` | double precision | nullable, `CHECK` > 0. Largeur ÷ hauteur de la photo, lue dans le fichier |

- Contrainte `CHECK` du cadrage : les quatre colonnes `framing_*` sont nulles ensemble ou renseignées ensemble.
- Contrainte `CHECK` de la couverture : `is_cover` implique `in_gallery`.
- Index unique partiel (`vivarium_id`) `where is_cover` : une couverture au plus par vivarium.
- Index (`vivarium_id`, `in_gallery`, `taken_on`, `id`) : la grille, ses lots et les photos voisines.
- Index (`log_entry_id`, `id`) : photos des entrées d'une page, dans l'ordre d'envoi, et mise à `NULL` à la suppression d'une entrée.

Contrôles applicatifs, sous verrou de l'entrée : 10 photos au plus par entrée, toutes à la même date. Supprimer une entrée supprime ses photos hors de la galerie dans la même transaction ; la clé étrangère ne fait que délier les autres.

## Requêtes clés

- **Dernière et avant-dernière valeur par type** (tuiles du tableau de bord) : `tracked_measures CROSS JOIN LATERAL (… ORDER BY measured_at DESC LIMIT 2)`, qui parcourt l'index unique à rebours. Le coût dépend du nombre de mesures suivies, pas du nombre de mesures du vivarium.
- **État et niveau des mesures suivies de l'accueil** ([10](features/10-target-ranges.md)) : la dernière valeur de chaque mesure suivie des vivariums affichés, en une seule requête (`tracked_measures` des vivariums de la liste `CROSS JOIN LATERAL (… LIMIT 1)` sur l'index unique), comparée aux bornes pour compter les « hors limites » et « à surveiller » par vivarium et dire si tout est dans la cible. Depuis la [14](features/14-measure-schedule.md), le `CROSS JOIN LATERAL` devient un `LEFT JOIN LATERAL (… LIMIT 1) ON true` et la requête renvoie aussi l'instant de la dernière valeur, le code du type (jointure à `measure_types`), triés par position, pour les mesures suivies qui ont une borne ou une durée, y compris sans mesure. Une ligne sans mesure n'a ni valeur ni instant : elle n'est comparée à aucune borne et ne compte dans aucun état. Le niveau n'est pas calculé par la requête mais par l'application, à partir de l'instant renvoyé : elle sert au niveau de chaque mesure suivie, à « Tout est dans la cible », à la liste « À faire » et à `list_vivariums`.
- **Date du dernier relevé** de chaque vivarium d'une liste (une sous-requête `max(measured_at)` par vivarium, en une seule requête, mesures manuelles seulement) : servie par l'index partiel des mesures manuelles. **Dernière mesure des capteurs actifs** de chaque vivarium de l'accueil : une sous-requête dans la même requête, qui lit la dernière mesure de chaque capteur non désactivé (`devices CROSS JOIN LATERAL (… ORDER BY measured_at DESC LIMIT 1)` sur l'index (`device_id`, `measured_at`)) et en garde la plus récente ; le coût dépend du nombre de capteurs, pas du nombre de mesures. **Plus ancienne mesure** (`min(measured_at)`, toutes sources) : servi par l'index (`vivarium_id`, `measured_at`). Les deux donnent la valeur sans lire les mesures.
- **Types mesurés** d'un vivarium (filtres d'Activité), pour la source choisie (relevés, un capteur, tous les capteurs) : une semi-jointure de `measure_types` vers l'index unique, une recherche par type du catalogue. Exception acceptée : pour un seul capteur, un type que seuls d'autres capteurs envoient est relu en entier ; la page ne le fait qu'à l'ouverture, pas au dépliage d'une journée.
- **Activité** ([20](features/20-activity.md)), qui sert l'historique des relevés, celui des capteurs et le journal : d'abord les 20 jours locaux de la page, à partir de sa date, puis tous leurs éléments par une plage d'instants. Les jours de capteur se trouvent en sautant d'un jour au précédent par l'index (dernière mesure avant le début du jour déjà trouvé), sans lire les mesures d'une journée pour savoir qu'elle existe, dans une seule requête récursive. Exception acceptée : filtrer à la fois sur un capteur et un paramètre qu'il n'envoie plus peut relire ses mesures plus récentes, faute d'un index sur les trois colonnes, trop coûteux pour ce seul cas. Minimum, maximum, moyenne et nombre sont agrégés par la base, par jour local, capteur et type ; les mesures brutes ne sont lues que pour la journée ou l'heure dépliée. Pas de nombre total de pages. Les relevés d'un jour sont leurs instants distincts, lus avec leurs mesures manuelles par les index partiels ; les entrées du journal sont triées par `occurred_at` puis `id` décroissants, avec leurs auteurs chargés en une requête, et le volume du vivarium est lu une fois pour les pourcentages. L'expression de jour local (`occurred_at AT TIME ZONE :tz`) n'est pas indexable : la recherche des jours parcourt les éléments du vivarium par l'index, ce qui reste petit.
- **Grille des photos** ([22](features/22-gallery.md)) : les photos d'un vivarium, dans la galerie ou masquées, triées par `taken_on` puis `id` décroissants, 60 par lot. Un lot commence après la date et l'identifiant de la dernière photo reçue (`(taken_on, id) < (…)`), par l'index, sans `OFFSET`. Les auteurs sont chargés en une requête. Les voisines d'une photo en plein écran sont deux recherches sur le même index.
- **Photos des entrées** d'une page ([23](features/23-log-photos.md)) : une requête sur `photos` pour toutes les entrées affichées (Activité, page d'un habitant, `list_log_entries`), par l'index (`log_entry_id`, `id`), et leurs auteurs en une autre.
- **Photos de `list_photos`** : galerie et masquées ensemble, triées par `taken_on` puis `id`, 50 par page numérotée. Sans filtre de galerie, le tri n'est pas servi par l'index : accepté, un bac a au plus quelques milliers de photos.
- **Couverture des vivariums** d'une page (cuves, mini-cuves, sélecteur de bac) : une requête sur `photos` pour tous les vivariums affichés, par l'index unique partiel.
- **Plus ancienne entrée** du journal (`min(occurred_at)`, règle de la mise en service) : servie par l'index (`vivarium_id`, `occurred_at`).
- **Suggestions de produits** : les entrées `product` des vivariums visibles de l'utilisateur (propriétaire ou membre, archivés compris), regroupées par `lower(product_name)` avec la plus récente de chaque groupe (`DISTINCT ON`, par `occurred_at` puis `id`), triées de la plus récente à la plus ancienne, 100 au plus, en une requête. Une seconde requête donne, pour ces produits, la plus récente entrée **qui a une dose** sur le vivarium ouvert (dose et unité) et, à défaut, sur les autres vivariums visibles (unité seule).
- **Tâches et prévisions dues de l'accueil** ([15](features/15-routine.md)) : pour les vivariums affichés, une requête sur `recurring_tasks` avec un `LEFT JOIN LATERAL (… ORDER BY occurred_at DESC LIMIT 1) ON true` sur l'index (`recurring_task_id`, `occurred_at`), qui donne l'instant de la dernière entrée liée de chaque tâche ; une requête sur les `planned_entries` datées de ces vivariums, au plus tard d'aujourd'hui dans le fuseau de l'utilisateur. L'échéance et la marque sont calculées par l'application, à l'instant de la requête. `list_vivariums` réutilise ces requêtes.
- **Agenda d'un vivarium** (la page « À faire », ou la période de `list_agenda`) : la requête des tâches récurrentes ci-dessus, restreinte au vivarium ; les `planned_entries` du vivarium, toutes pour la page, datées au plus tard du dernier jour de la période pour `list_agenda`, en retard comprises, par l'index (`vivarium_id`, `due_on`) ; la dernière valeur des mesures suivies, par la requête des tuiles. Les projections et les échéances des paramètres sont calculées par l'application : le nombre de requêtes ne dépend ni du nombre de tâches ni de la longueur de la période. L'**agenda global** fait les mêmes requêtes sur tous les vivariums en service que l'utilisateur voit (ceux de l'accueil), sans requête par vivarium.
- **Nombre après chaque entrée** : une somme cumulée par fonction de fenêtre sur les entrées d'un habitant, dans l'ordre (`occurred_at`, `id`), par l'index (`inhabitant_id`, `occurred_at`, `id`). Elle repart d'une valeur à chaque **remise** : un comptage (son nombre) ou un retrait sans nombre (0), en partitionnant par le nombre de remises jusqu'à l'entrée comprise, pour qu'une remise ouvre sa propre partition ; une entrée sans nombre compte pour 0. Le nombre d'avant (`lag`) donne l'écart d'un comptage.
- **Nombre des habitants** (page Population, formulaire d'entrée, `list_inhabitants`) : cette fenêtre sur les entrées de tous les habitants des vivariums affichés, en une requête (les entrées `category = 'inhabitants'` des vivariums, par l'index (`vivarium_id`, `category`, `occurred_at`)), qui garde pour chacun le nombre après sa dernière entrée, l'instant de sa première entrée et son départ (la première entrée de la dernière suite d'entrées à 0). Le nombre ne dépend pas d'une requête par habitant. La même requête dit quels habitants sans entrée sont prévus, par une jointure `LATERAL` sur leurs `planned_entries` `arrival` ou `birth` (par l'index `planned_entries (inhabitant_id)`) ; la requête des entrées prévues dit de même, pour chacune, si y renoncer supprimerait la fiche de son habitant (aucune entrée, ni tâche ni autre prévision qui le désigne), par des sous-requêtes `EXISTS` sur les index `inhabitant_id`, sans requête par prévision. Page d'un habitant : la même sur ses entrées, puis paginée. Le dernier changement et la mini-courbe des habitants actuels (page Population), la synthèse et la courbe (page d'un habitant) relisent cette fenêtre sur toutes leurs entrées, en une requête de plus par page ([19](features/19-interface-redesign.md#population-17-18)). **Journal** et `list_log_entries` : la même sur toutes les entrées des habitants présents dans la page, en une requête, pour le nombre après chaque entrée et l'écart. La vérification du nombre jamais négatif relit de même toutes les entrées de l'habitant, sous verrou de sa ligne.
- **Suggestions d'espèces** : les `inhabitants` des vivariums visibles de l'utilisateur, regroupés par `lower(species)` avec le plus récent de chaque groupe (`DISTINCT ON`, par `created_at` puis `id`), 100 au plus, en une requête.
- **Suggestions de tâches** : même requête que les suggestions de produits, sur les entrées `maintenance`, regroupées par `lower(task)`, sans seconde requête.
- **Série d'un graphe** : valeurs brutes si la plage contient ≤ `MAX_CHART_POINTS` (500) points, sinon moyenne, min et max par intervalle pour revenir sous cette limite. 500 est une heuristique : un graphe fait 300 à 1000 px de large, au-delà d'un point par pixel rien ne se voit ; la série pèse ~20 Ko et reste fluide en SVG sur téléphone. En saisie manuelle (≈ 365 mesures/an) les valeurs brutes suffisent presque toujours ; l'agrégation sert surtout aux capteurs (jusqu'à 1 440 mesures par jour et par type) et à la plage « tout ». Pourra être revu (nombre de points selon la largeur du graphe, ou algorithme LTTB). Les intervalles d'un jour ou plus sont calculés dans le fuseau de l'utilisateur (`date_bin(…, measured_at AT TIME ZONE :tz, …)`), pour qu'un « jour » corresponde au jour local, y compris les jours de 23 ou 25 heures au changement d'heure.
- **Mini-courbes** : une requête pour toutes les tuiles ; un type qui a plus de 100 mesures sur les 30 jours est agrégé en moyennes de 12 heures ([12](features/12-sensors.md)), intervalles en temps absolu (de moins d'un jour, comme pour les graphes) à partir du début de la plage `30d`.
- **Variation sur 24 h** d'une dernière valeur de capteur : une recherche `LATERAL … measured_at BETWEEN dernière − 48 h AND dernière − 24 h ORDER BY measured_at DESC LIMIT 1` par mesure suivie, sur l'index unique, dans une requête de plus, une seule pour toutes les tuiles.
