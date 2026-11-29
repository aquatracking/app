# 0008 — Serveur OAuth intégré, clients identifiés par CIMD

- **Statut** : acceptée (2026-11)

## Contexte
Après la 2.0, l'application ajoute un serveur MCP ([spec 08](../features/08-mcp.md)) pour que les assistants web et mobiles (claude.ai, ChatGPT) consultent les vivariums et saisissent des relevés. Ces assistants appellent l'instance depuis leur propre cloud. Ils ne permettent pas de saisir un jeton fixe dans un en-tête : chez Claude, c'est une bêta réservée à quelques organisations, et ChatGPT ne le permet pas du tout. Ils attendent un serveur sans authentification ou protégé par **OAuth**, selon la spec d'autorisation de MCP (révision 2026-07-28).

La vision prévoyait des **tokens personnels** (access tokens Adonis copiés par l'utilisateur), ce qui suffit aux clients locaux mais pas aux assistants web. Adonis ne fournit pas de serveur d'autorisation OAuth. Le SDK MCP v2 non plus : il a retiré ses aides côté serveur d'autorisation et renvoie vers un fournisseur dédié.

Pour l'enregistrement des clients, la spec MCP préfère les **Client ID Metadata Documents** (CIMD : le `client_id` est l'URL HTTPS d'un document JSON qui décrit le client). Elle déprécie l'enregistrement dynamique (DCR, RFC 7591). claude.ai et ChatGPT prennent en charge CIMD.

## Décision
- **L'application est son propre serveur d'autorisation OAuth 2.1**, limité à ce que MCP exige :
  - code d'autorisation avec PKCE S256 ;
  - `resource` (RFC 8707) ;
  - `iss` dans la réponse (RFC 9207) ;
  - métadonnées RFC 9728 et RFC 8414 ;
  - jetons de rafraîchissement à usage unique.
  
  Pas d'OpenID Connect, pas de `client_credentials`, pas d'introspection.
- **Clients publics identifiés par CIMD seulement.** Pas de DCR, pas de clients pré-enregistrés, pas de table de clients : le document est lu à chaque demande d'autorisation, avec des protections contre le SSRF.
- **Pas de tokens personnels** pour l'instant : les clients locaux (Claude Code, Claude Desktop) passent eux aussi par OAuth, avec une URL de retour en `localhost`.
- **Jetons d'accès = access tokens d'Adonis** (`DbAccessTokensProvider`) délivrés à l'**application connectée** (`ConnectedApp`, modèle « tokenable ») et non à l'utilisateur. Ils durent 1 heure et portent les droits en abilities. Le middleware `mcpAuth` de `/mcp` les vérifie avec ce provider (`ConnectedApp.accessTokens.verify`) plutôt qu'un guard de `config/auth.ts` : un second guard ferait de l'utilisateur de chaque requête soit un `User`, soit une `ConnectedApp`, dans tout le code typé. Supprimer l'application connectée supprime ses jetons par cascade. Les codes d'autorisation et le jeton de rafraîchissement, que le provider ne gère pas, sont hachés en base comme les invitations.

## Alternatives écartées
- **Fournisseur d'identité externe** (Authentik, Keycloak…) : il deviendrait une dépendance obligatoire, contraire au principe « rien au-delà de PostgreSQL » ([vision](../vision.md)).
- **Serveur MCP sans authentification** ou protégé par un secret dans l'URL : inacceptable pour des données personnelles exposées sur Internet.
- **DCR** : déprécié par la spec. Il obligerait à stocker des clients créés par n'importe qui et à les nettoyer.
- **Aides OAuth du SDK v1** (`mcpAuthRouter`) : elles dépendent d'Express, sont dépréciées et seront retirées en v3.
- **Tokens personnels seuls** : inutilisables depuis claude.ai et ChatGPT.

## Conséquences
- L'application contient du code de sécurité écrit à la main (flux OAuth, lecture d'URL arbitraires). Les critères MCP-1 à MCP-13 et MCP-27 à MCP-28 le couvrent, et toute modification de ce code est relue avec la RFC concernée.
- `APP_URL` doit être exactement l'URL publique : il sert d'`issuer` et de `resource`, que les clients comparent à l'identique.
- L'instance doit être joignable depuis les adresses de sortie d'Anthropic et d'OpenAI, et elle fait des requêtes sortantes vers les documents des clients.
- Les capteurs (hors périmètre) réutiliseront les access tokens d'Adonis, mais avec leur propre modèle « tokenable » et leurs propres abilities, sans OAuth.
- Le rejeu d'un jeton de rafraîchissement n'est pas détecté (recommandation de la RFC 9700 §4.14.2) : un jeton volé et utilisé avant l'assistant légitime garde l'accès jusqu'à la révocation de l'application connectée depuis le profil, ou son expiration. Choix assumé pour une instance auto-hébergée : les jetons ne transitent qu'entre l'instance et les serveurs de l'éditeur de l'assistant, et la détection obligerait à garder l'empreinte du jeton précédent, au risque de révoquer un assistant qui rejoue légitimement une requête après une coupure réseau.
- Si un assistant important ne prend pas en charge CIMD, ajouter DCR demandera une table de clients et une révision de cette ADR.
