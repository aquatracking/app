# 0009 — Serveur OAuth fourni par `@adonisjs/sesame`

- **Statut** : proposée (2026-12). Remplacerait l'[ADR 0008](0008-serveur-oauth-integre-cimd.md) une fois acceptée.

## Contexte
L'[ADR 0008](0008-serveur-oauth-integre-cimd.md) a fait écrire dans l'application un serveur d'autorisation OAuth 2.1 pour le serveur MCP ([spec 08](../features/08-mcp.md)). Elle partait du principe qu'« Adonis ne fournit pas de serveur d'autorisation OAuth », ce qui est faux : le package officiel **`@adonisjs/sesame`** existe, avec un guide dédié au MCP ([introduction](https://docs.adonisjs.com/guides/oauth-server/introduction), [jetons et grants](https://docs.adonisjs.com/guides/oauth-server/tokens-and-grants), [MCP](https://docs.adonisjs.com/guides/oauth-server/mcp), [référence](https://docs.adonisjs.com/guides/oauth-server/reference)). La règle 3 d'`AGENTS.md` impose d'utiliser une brique Adonis plutôt que d'écrire le code.

Le code concerné compte environ 1 200 lignes de sécurité écrites à la main : `OAuthService`, `ClientMetadataService`, `ConnectedAppService`, les trois contrôleurs `oauth/*`, le middleware `mcpAuth`, les modèles `ConnectedApp` et `OAuthAuthorizationCode`, leurs validators et exceptions.

Cette ADR confronte Sesame **0.11.0** à chaque décision de la 0008 et à chaque critère MCP-* de la spec 08. Elle s'appuie sur la doc et sur une lecture du code publié sur npm (`build/` du tarball 0.11.0). Les constats tirés du code sont marqués *(code)*.

## Ce que Sesame fournit
- Code d'autorisation avec PKCE S256 obligatoire, `resource` (RFC 8707) avec liaison du jeton à la ressource (`requireAudience`), `iss` sur toutes les redirections vers le client, métadonnées RFC 8414 et RFC 9728 (y compris `/.well-known/oauth-protected-resource/<chemin>`).
- Clients CIMD (`clientIdMetadataDocuments`), DCR désactivable (`allowDynamicRegistration`, défaut `false`).
- Grants (un consentement d'un utilisateur à un client) auxquels se rattachent codes, jetons d'accès et de rafraîchissement ; `listGrants`, `findGrant`, `revokeGrant`, `revokeGrants`, `revokeAllForUser`.
- Jetons opaques, seul leur SHA-256 est stocké ; guard `oauth` vérifié en base à chaque requête (révocation immédiate).
- Rotation atomique des jetons de rafraîchissement avec détection du rejeu, révocation et introspection (`/oauth/revoke`, `/oauth/introspect`), commande `sesame:purge`.
- Pas de HTML : les pages de connexion et de consentement restent celles de l'application.

## Confrontation avec les décisions de la 0008

| Décision de la 0008 | Avec Sesame | Verdict |
|---|---|---|
| Serveur OAuth 2.1 limité au besoin MCP (PKCE S256, `resource`, `iss`, RFC 9728/8414, refresh à usage unique) | Tout est fourni. Sesame ajoute aussi des routes qu'on n'utilise pas : `/oauth/revoke`, `/oauth/introspect`, `/oauth/client-info`, `/oauth/userinfo`, `/jwks` et `/.well-known/openid-configuration`. `registerRoutes()` ne permet pas de les choisir. Sans clé `jwk` ni `oidcProvider`, OIDC reste désactivé | Couvert. La surface d'attaque s'élargit un peu, mais ces routes viennent de la bibliothèque et non de notre code |
| Pas d'OpenID Connect, pas de `client_credentials`, pas d'introspection | OIDC et `client_credentials` désactivés par défaut. L'introspection est toujours exposée, limitée aux jetons du client qui la demande | Écart mineur, accepté |
| Clients CIMD seulement, **pas de table de clients**, document relu à chaque autorisation | Table `oauth_clients` obligatoire. Un client CIMD n'est validé qu'en mémoire tant que l'utilisateur n'est pas connecté, puis il est **enregistré avant le consentement**. Le document est remis en cache selon son `Cache-Control`, entre 5 min et 24 h (`cache.minTtl`/`maxTtl`), et relu à l'expiration. `/oauth/token` utilise le client enregistré sans relire le document. DCR reste à `false` | **Changement accepté.** La table ne contient que des clients qu'un utilisateur connecté a commencé à autoriser : on ne retrouve pas le problème de la DCR (des clients créés par n'importe qui). Proposition : `cache.maxTtl: '1h'`, pour qu'un client qui retire une URL de retour soit pris en compte vite |
| Pas de tokens personnels | Inchangé | — |
| Jetons d'accès = access tokens Adonis sur `ConnectedApp`, 1 h, droits en abilities | Table `oauth_access_tokens` propre à Sesame, liée au grant, `accessTokenTtl: '1h'`, droits dans `guard.scopes`. `ConnectedApp`, `auth_access_tokens` et les abilities disparaissent | Remplacé |
| Pas de second guard dans `config/auth.ts`, sinon l'utilisateur serait typé `User \| ConnectedApp` | Le guard Sesame renvoie l'**utilisateur** (`oauthUserProvider({ model: User })`), et le client et les droits sont des propriétés du guard (`clientId`, `grantId`, `scopes`). L'utilisateur reste un `User` partout | **L'objection tombe.** Proposition : un guard `mcp` (`resource: '/mcp'`, `requireAudience: true`) et `web` qui reste le guard par défaut |
| Codes et refresh hachés comme les invitations | Hachés en SHA-256 par Sesame | Couvert |
| Rejeu d'un refresh **non détecté** (choix assumé) | Détecté : un jeton déjà tourné et présenté hors de la période de grâce **révoque tout le grant**. Pendant la période de grâce (`refreshTokenRotationGracePeriod`, défaut 120 s), il donne une nouvelle paire. Un code d'autorisation rejoué révoque aussi son grant | **Mieux que la 0008**, voir « Points à trancher » |

## Confrontation avec les critères de la spec 08

« Natif » : Sesame le fait tel quel. « Config » : un réglage suffit. « Notre code » : il reste une adaptation à écrire. « Spec » : la spec doit changer.

| Critère | Sesame | Reste à faire |
|---|---|---|
| **MCP-1** 401 + `WWW-Authenticate`, métadonnées | Natif. Le guard ajoute `resource_metadata` au défi. Écarts dans les métadonnées : `token_endpoint_auth_methods_supported` vaut `none`, `client_secret_basic` et `client_secret_post` *(code)* ; `scopes_supported` ajoute `offline_access` ; `introspection_endpoint` et `revocation_endpoint` apparaissent | Spec : le critère exige que `none` soit présent, pas qu'il soit seul |
| **MCP-2** URL de retour locale sans port, rejet des documents invalides sans redirection | La comparaison sans port vaut pour `localhost`, `127.0.0.1` et `[::1]` *(code, `isRedirectUriAllowed`)*. Un client ou une URL de retour invalide lève une erreur **avant** toute redirection | Notre code : afficher ces `OAuthError` dans la page `oauth/error` (gestionnaire d'exceptions, requêtes HTML). Spec : document limité à 5 Ko par défaut (config `maxResponseSize: 10240` pour garder 10 Ko) ; `client_id` d'au plus 255 caractères et dont l'hôte n'est pas une adresse IP (nous : 2048) |
| **MCP-2 / MCP-5** `client_name` absent → domaine | **Refusé** : `client_name` est obligatoire *(code)* | Spec, ou l'adaptation du fetcher décrite plus bas |
| **MCP-5** un client qui déclare `private_key_jwt` est traité comme public | **Refusé** : *« private_key_jwt client authentication is not supported »* *(code, `assertDocumentIdentity`)*. ChatGPT déclare `private_key_jwt` (constaté à la feature 08, test MCP-5) | **Bloquant**, voir « Points à trancher » |
| **MCP-3** SSRF | Natif. Toutes les adresses résolues sont vérifiées au moment de la connexion (bouclage, privées, lien local, IPv4 mappées en IPv6) ; pas de redirection suivie, réponse 200 seulement ; délai de 5 s sur tout l'échange ; JSON seulement ; `HTTPS_PROXY` ignoré | Équivalent à `ClientMetadataService`. Les tests remplacent le fetcher par le conteneur, comme le prévoit la doc |
| **MCP-4** connexion puis retour à la demande | `loginPage` reçoit la requête d'autorisation en paramètres ; `/oauth/authorize` revalide tout au retour | Notre code : la connexion revient sur `/oauth/authorize` sans devenir un redirecteur ouvert |
| **MCP-5** page de consentement SSR, droits réduits possibles | La page reste la nôtre. Sesame redirige vers `consentPage` avec un `auth_token` ; on lit la demande par `findPendingAuthorizationRequest` ; le formulaire natif est soumis à `POST /oauth/consent` avec `scope=read` pour n'accorder que la lecture. Le consentement est **toujours** affiché pour un client CIMD | Natif, avec la page Inertia actuelle adaptée |
| **MCP-6** `code`, `state`, `iss` ; refus `access_denied` ; demande illisible, expirée ou d'un autre utilisateur refusée | Natif. La demande en attente est stockée **en base**, son jeton haché, liée à l'utilisateur et valable `authorizationRequestTtl` (10 min) ; elle n'est plus chiffrée dans le formulaire | Spec : remplacer « chiffrée avec la clé de l'instance » par la demande en attente de Sesame |
| **MCP-7** paramètres invalides → page d'erreur, **jamais de redirection** | **Écart** : une fois l'URL de retour validée, Sesame **redirige** vers le client avec l'erreur pour `invalid_scope`, `invalid_target`, PKCE absent ou `plain`, et `prompt=none` sans session (`login_required`) *(code, `redirect_error`)*. C'est conforme à RFC 6749, mais avec CIMD n'importe qui peut publier un document qui déclare n'importe quelle URL de retour : l'instance redirigerait vers elle sans connexion ni consentement. De plus, `resource` est facultatif chez Sesame et `state` n'a pas de longueur maximale | Voir « Points à trancher » |
| **MCP-8** échange du code, 1 h, droits | Natif (`accessTokenTtl: '1h'`) | La connexion se crée au consentement (grant), plus à l'échange |
| **MCP-9** mauvais vérifieur, client, URL, code expiré ou rejoué | Natif. Le rejeu d'un code révoque en plus son grant. Délai d'expiration `authorizationCodeTtl: '5m'` (défaut 10 min) | Config |
| **MCP-10** refresh à usage unique ; l'ancien reste valable si la création échoue | Rotation atomique (accès et refresh écrits ensemble). L'ancien jeton reste accepté pendant la période de grâce | Spec et test : « refusé une fois la période de grâce passée ; un rejeu hors période révoque l'application connectée ». Le cas « échec de création » n'a plus d'objet (transaction) : on supprime ce test et on le justifie dans la PR |
| **MCP-11** se reconnecter **remplace** l'application connectée | **Écart** : chaque consentement crée un **nouveau grant**, et les anciens restent valables | Notre code : notre contrôleur de consentement appelle `revokeGrants({ userId, clientId })` puis `approveAuthorization`. L'ancien accès est donc coupé dès le nouveau consentement, et non plus à l'échange du code |
| **MCP-12** jeton expiré refusé ; jeton refusé hors `/mcp` ; session refusée par `/mcp` | Le guard `mcp` lit seulement `Authorization: Bearer`. Les routes de l'interface utilisent `web`. Ne pas utiliser le middleware `scopes` de Sesame : il laisse passer une session | Natif, avec une route `/mcp` qui appelle `auth.use('mcp').authenticate()` |
| **MCP-13** expiration après 90 jours **sans usage** | Le grant expire à `max(fin de l'accès, fin du refresh)`, et chaque rotation repousse cette date de `refreshTokenTtl` *(code, `#resolveGrant`)*. `listGrants` n'affiche que les grants actifs | Config `refreshTokenTtl: '90d'`. Spec : « 90 jours sans rafraîchissement ». Un assistant actif rafraîchit au moins une fois par heure : l'écart avec « 90 jours sans appel à `/mcp` » est d'au plus une heure |
| **MCP-14** outils selon les droits | `guard.scopes` | Notre code : `write` implique `read` côté outils, car Sesame traite les scopes séparément (`scope=write` seul donne `['write']`) |
| **MCP-15 à 21, 29, 30** outils, messages, journal | Hors OAuth | Le contexte des outils passe de `ConnectedApp` à { utilisateur, `grantId`, `clientId`, droits } |
| **MCP-22** reset du mot de passe | `revokeAllForUser(userId)` | Natif, appelé depuis le service existant |
| **MCP-23** profil | `listGrants({ userId })` : grants actifs, du plus récent au plus ancien, avec le client (nom, `client_id`). Pas de « dernière utilisation » | Notre code : dernière utilisation ≈ `grant.updatedAt` (mis à jour à chaque rotation, donc à l'heure près) ; « jamais » si le grant n'a pas été rafraîchi depuis sa création |
| **MCP-24** révocation, 404 pour un autre utilisateur | `findGrant`, puis `revokeGrant({ grantId, userId })` | La policy Bouncer est conservée (règle 4) : `findGrant`, puis la policy (404 si le grant n'appartient pas à l'utilisateur), puis `revokeGrant` |
| **MCP-25** suppression du compte | **Écart** : `user_id` est un `string` **sans clé étrangère** dans les migrations de Sesame | Les migrations publiées dans `database/migrations` deviennent les nôtres : `user_id` en `uuid` avec une FK vers `users` en `CASCADE` dans `oauth_grants`, `oauth_access_tokens`, `oauth_refresh_tokens`, `oauth_authorization_codes` et `oauth_pending_authorization_requests` |
| **MCP-26** dernière utilisation au plus une fois par heure | Plus d'écriture à chaque appel de `/mcp` : on la déduit de la dernière rotation | Spec |
| **MCP-27** `Origin` étranger 403, GET/DELETE 405 | Hors Sesame | Notre middleware, réduit à la vérification de l'`Origin` |
| **MCP-28** limitation de débit | Sesame n'en parle pas | Notre code (`@adonisjs/limiter`) : groupe `/oauth` avec un middleware de débit par IP ; `/mcp` limité par grant (`grantId`) et échecs d'authentification par IP, avec l'événement `oauth_auth:authentication_failed` ou le middleware actuel |

## Points à trancher

1. **Table `oauth_clients`** : accepter. Elle ne contient que des clients CIMD qu'un utilisateur connecté a commencé à autoriser. Sesame ne les supprime jamais (`sesame:purge --clients` ne vise que la DCR). Ce sont quelques lignes par assistant, jamais nettoyées.

2. **Période de grâce des refresh** : **120 s (défaut)**. La 0008 avait refusé la détection du rejeu, de peur de couper un assistant qui rejoue sa requête après une coupure réseau. La période de grâce règle exactement ce cas : le client garde l'accès s'il rejoue dans les deux minutes. Hors de cette fenêtre, un rejeu révoque l'application connectée (RFC 9700 §4.14.2). Avec `0`, une simple coupure réseau révoquerait l'assistant, ce que la 0008 voulait éviter.

3. **Jetons et guard** : adopter les jetons de Sesame et un guard `mcp` dans `config/auth.ts`. L'objection de la 0008 tombe, car le guard renvoie un `User`. Le middleware `mcpAuth` se réduit à `Origin` + limitation de débit + `auth.use('mcp').authenticate()`, et `ctx.connectedApp` disparaît.

4. **Application connectée** : elle devient le **grant** de Sesame. On garde le libellé et le terme du glossaire ; le modèle `ConnectedApp` disparaît. Expiration : `refreshTokenTtl: '90d'`, ce qui conserve la règle des 90 jours sans usage, mesurée au dernier rafraîchissement. Le profil lit `listGrants` et révoque par `revokeGrant`. La règle « une seule par client » est appliquée par notre contrôleur de consentement (`revokeGrants` avant `approveAuthorization`).

5. **Consentement** : il reste notre page Inertia, avec un **formulaire HTML natif** soumis à `POST /oauth/consent`, de la route Sesame ou de notre contrôleur. Le retour vers le client est une redirection vers un autre site, qu'Inertia ne suit pas. Il s'affiche à chaque autorisation pour un client CIMD, comme aujourd'hui.

6. **Redirection des erreurs (MCP-7)** : garder la règle de la spec, **jamais de redirection automatique**. Un middleware sur `GET /oauth/authorize` vérifie d'abord ce que Sesame redirigerait : `resource` présent et égal à `APP_URL/mcp`, `scope` ⊂ {`read`, `write`}, `code_challenge` en S256, `state` ≤ 512, pas de `prompt=none`. Toute erreur affiche `oauth/error`. Après Sesame, une redirection vers le client qui porte un `error` (cas restant : un document qui restreint ses `scope`) est remplacée par la page d'erreur. Le middleware fait une trentaine de lignes. L'autre choix, accepter le comportement standard de Sesame, ferait de l'instance un redirecteur ouvert vers toute URL déclarée dans un document CIMD.

7. **`private_key_jwt` et `client_name`** (bloquant pour ChatGPT) : Sesame refuse le document. Deux voies, à combiner :
   - **à court terme**, une sous-classe de `ClientMetadataDocumentFetcher`, enregistrée dans le conteneur par un provider. La doc présente ce remplacement comme un point d'extension (`fetch()` peut être redéfini). La sous-classe ne fait que réécrire le document lu : `token_endpoint_auth_method` → `none` quand `none` figure dans `token_endpoint_auth_methods_supported` ; `client_name` absent → domaine du `client_id`. Elle compte une vingtaine de lignes, sans toucher aux protections SSRF ;
   - **à moyen terme**, ouvrir une issue sur `adonisjs/sesame` pour qu'un client qui accepte aussi `none` soit traité comme public, puis supprimer la sous-classe.

8. **Limitation de débit** : garder la nôtre, telle que décrite par MCP-28, appliquée au groupe de routes Sesame et à `/mcp` (clé par `grantId` au lieu de l'application connectée).

9. **SSRF** : le fetcher de Sesame est au moins aussi strict que `ClientMetadataService` (vérification de chaque adresse au moment de la connexion, pas de redirection, délai global, taille, type). On supprime `ClientMetadataService`. Réglages : `fetchTimeout: '5s'`, `maxResponseSize: 10240`.

10. **Stabilité (0.x)** : c'est le risque principal.
    - 0.11.0, publiée sur npm le 2026-11-13. C'est la première version publiée sous `@adonisjs/sesame` : le dépôt, créé en 2026-03 sous `Julien-R44/sesame`, a sorti environ une version mineure par mois depuis 2026-09.
    - La 0.8 a demandé des migrations de mise à niveau (`sesame:upgrade 0.8`).
    - Le dépôt compte peu d'utilisateurs visibles (5 étoiles). Une issue est ouverte, qui nous concerne : un octet NUL dans `client_id` provoque une erreur 500 sous PostgreSQL. Il faudra la couvrir par la validation préalable du point 6.
    - Mesures : version **exacte** dans `package.json` (`0.11.0`, sans `^`), chaque montée de version dans une PR dédiée avec les tests MCP-*, et migrations de Sesame copiées dans `database/migrations`. Elles deviennent donc les nôtres et ne changent jamais en dehors d'une montée de version.

11. **Migration des applications connectées existantes** : **reconnexion forcée**. Transférer les jetons demanderait d'écrire dans les tables internes de Sesame, avec des formats de hachage différents (les access tokens Adonis ne sont pas comparables). L'assistant reçoit `invalid_grant` au prochain rafraîchissement et l'utilisateur clique « Se reconnecter » dans son assistant. La 2.1.0 a trois semaines. On le signale dans les notes de version, et la version passe en 2.2.0.

12. **Purge** : Sesame garde les refresh révoqués (pour détecter le rejeu) et les jetons expirés jusqu'à `sesame:purge`, soit environ un refresh par heure et par assistant actif. Le point d'entrée Docker lance `node ace sesame:purge` à chaque démarrage, après les migrations (idempotent), et la [doc de déploiement](../deployment.md) le mentionne.

## Décision proposée
Remplacer le serveur OAuth écrit à la main par `@adonisjs/sesame` **0.11.0** (version exacte), configuré ainsi :
- `issuer: APP_URL`, `scopes: { read, write }`, `defaultScopes: ['read', 'write']`, `grantTypes: ['authorization_code', 'refresh_token']` ;
- `accessTokenTtl: '1h'`, `refreshTokenTtl: '90d'`, `refreshTokenRotationGracePeriod: 120`, `authorizationCodeTtl: '5m'`, `authorizationRequestTtl: '10m'` ;
- `clientIdMetadataDocuments: { fetchTimeout: '5s', maxResponseSize: 10240, cache: { maxTtl: '1h' } }`, `allowDynamicRegistration: false` ;
- ressource protégée `/mcp` (`registerProtectedResource`) et guard `mcp` (`resource: '/mcp'`, `requireAudience: true`).

Le code propre à l'application se limite aux points 4 à 8 et 12 :
- page de consentement et contrôleur de décision ;
- middleware de validation préalable de `/oauth/authorize` ;
- sous-classe du fetcher ;
- limitation de débit et `Origin` ;
- clés étrangères `user_id` ;
- dernière utilisation déduite du grant ;
- purge au démarrage.

Suppressions : `OAuthService`, `ClientMetadataService`, `ConnectedAppService`, contrôleurs `oauth/*`, modèles `ConnectedApp` et `OAuthAuthorizationCode`, `validators/oauth.ts`, exceptions OAuth, tables `connected_apps`, `oauth_authorization_codes` et `auth_access_tokens`. Les tables sont supprimées par une nouvelle migration avec un `down` qui les recrée vides.

## Alternatives
- **Garder la 0008** : aucun risque de dépendance 0.x, mais 1 200 lignes de sécurité à maintenir, pas de détection du rejeu, et la règle 3 n'est pas respectée.
- **Sesame sans adaptation** (redirection des erreurs, `client_name` et `private_key_jwt` refusés, une connexion par consentement) : moins de code, mais ChatGPT ne peut pas se connecter et l'instance devient un redirecteur ouvert. Écarté.
- **Attendre une version 1.0 de Sesame** : on garde le code écrit à la main sans échéance connue. On peut néanmoins ouvrir l'issue `private_key_jwt` dès maintenant.

## Conséquences
- `docs/architecture.md` : la ligne « Serveur d'autorisation OAuth » cite Sesame ; la ligne « Jetons d'accès des assistants » cite le guard `mcp`.
- `docs/data-model.md` : tables `oauth_*` de Sesame (avec nos FK) à la place de `connected_apps`, `oauth_authorization_codes` et `auth_access_tokens`.
- Spec 08 : critères MCP-1, 2, 5, 6, 10, 11, 13, 23, 26 réécrits comme indiqué ci-dessus ; glossaire : « application connectée » = grant OAuth.
- Les tests MCP-* sont adaptés (fetcher remplacé par le conteneur, temps avancé pour la période de grâce) sans être affaiblis. Le seul supprimé, « échec de création du jeton d'accès » (MCP-10), n'a plus d'objet avec une rotation transactionnelle.
- Chaque montée de version de Sesame est une PR dédiée qui relit les notes de version et fait tourner MCP-*.
- Les utilisateurs de la 2.1.0 reconnectent leurs assistants une fois.
