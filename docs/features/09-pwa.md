# 09 — Application installable (PWA)

## Objectif
Ouvrir AquaTracking depuis l'écran d'accueil du téléphone, comme une application, pour noter un relevé devant le bac sans passer par le navigateur. Sans réseau, voir un message clair au lieu d'une erreur du navigateur, et ne pas perdre un relevé en cours de saisie.

## User stories
- En tant qu'utilisateur, je veux ajouter AquaTracking à l'écran d'accueil de mon téléphone et l'ouvrir en plein écran, sans barre d'adresse.
- En tant qu'utilisateur, je veux qu'une page m'indique que je n'ai pas de connexion quand j'ouvre l'app sans réseau.
- En tant qu'utilisateur, je veux être prévenu quand un relevé n'a pas pu être envoyé faute de réseau, et pouvoir le renvoyer sans le ressaisir.

## Règles métier

### Principe
- L'**app installée** est l'instance ouverte depuis l'écran d'accueil ou le menu des applications, en mode `standalone`. Ce n'est pas une autre application : mêmes pages, mêmes règles, même compte ([CONTEXT](../CONTEXT.md#instance-et-utilisateurs)).
- **Rien n'est consultable ni saisissable hors ligne.** Le service worker ne met en cache que les assets de Vite et la page hors ligne : jamais une page de l'application, une réponse Inertia, une image de vivarium ni une donnée d'utilisateur. Il n'y a donc rien à vider à la déconnexion.
- L'installation passe par le navigateur (menu « Installer l'application » de Chrome, « Sur l'écran d'accueil » de Safari) : l'application n'affiche aucun bouton ni bandeau d'installation. La [doc de déploiement](../deployment.md#application-installable) l'explique.
- L'installation demande le HTTPS, déjà obligatoire ([déploiement](../deployment.md#https-et-reverse-proxy)).

### Manifest
- Fichier statique `public/manifest.webmanifest`, servi par le middleware static avec le type `application/manifest+json`, sans session et pendant l'installation de l'instance.
- Contenu :
  - `name` et `short_name` : `AquaTracking`. C'est un nom de marque : pas de traduction, pas de `lang` ni de `description` (le manifest est lu à l'installation, souvent avant toute connexion, donc sans langue d'utilisateur connue) ;
  - `start_url` : `/` (redirige vers la page d'accueil ou la connexion) ; `scope` : `/` ;
  - `display` : `standalone` ;
  - `background_color` et `theme_color` : `#ffffff`, la couleur de fond du thème clair (`--background`) ;
  - `icons` : PNG 192 × 192 et 512 × 512 (`purpose: any`), et PNG 512 × 512 `purpose: maskable`.

### Icônes
- Générées une seule fois depuis `public/favicon.svg`, puis committées dans `public/icons/` :
  - `icon-192.png`, `icon-512.png` ;
  - `icon-maskable-512.png` : le logo tient dans le cercle central de 80 % (zone de sécurité), le reste est rempli de la couleur de fond ;
  - `apple-touch-icon.png` : 180 × 180, sans transparence.
- L'outil de génération n'est pas une dépendance du projet. Si le logo rend mal en maskable, une variante dessinée à la main le remplace.

### Balises du layout
`resources/views/inertia_layout.edge` ajoute, pour toutes les pages :
- `<link rel="manifest" href="/manifest.webmanifest">` ;
- `<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">` ;
- `<meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)">` et `<meta name="theme-color" content="#0a0a0a" media="(prefers-color-scheme: dark)">`, les couleurs de fond (`--background`) des thèmes clair et sombre, pour la barre d'état de l'app installée.

### Service worker
- Écrit à la main (pas de Workbox ni de `vite-plugin-pwa` : l'application n'a pas d'`index.html` produit par Vite, et un service worker ne contrôle que les URL situées sous son propre chemin, donc pas les pages s'il était servi depuis `/assets/`).
- Servi par une route nommée sur `/sw.js`, à la racine, avec `Content-Type: text/javascript` et `Cache-Control: no-cache` : le navigateur vérifie ainsi à chaque visite qu'il n'a pas changé. La route est accessible sans session et pendant l'installation de l'instance.
- Il contient la **version de l'application** (`package.json`), qui nomme son cache : `aquatracking-<version>`. Une nouvelle version donne donc un nouveau service worker.
- Enregistré par `inertia/app.ts`, côté client et **en production seulement** (`import.meta.env.PROD`), avec le scope `/`. Un échec d'enregistrement (navigateur sans service worker, HTTP) est ignoré : l'application fonctionne comme sans PWA.
- **Installation** : il met en cache la page hors ligne, demandée au réseau sans cache HTTP (`cache: 'reload'`).
- **Activation** : il supprime les caches dont le nom n'est pas le sien, puis prend le contrôle des pages ouvertes (`skipWaiting`, `clients.claim`). La mise à jour est automatique, sans bandeau : aucune page n'étant en cache, rien de périmé n'est servi, et les assets de Vite ont un hash dans leur nom.
- **Requêtes** : seules les requêtes `GET` de même origine sont traitées.
  - Navigation (chargement complet d'une page) : demandée au réseau. Si le réseau échoue (aucune réponse), il répond avec la page hors ligne en cache. Une réponse d'erreur du serveur (404, 500) est rendue telle quelle.
  - `/assets/*` : servi depuis le cache s'il y est, sinon demandé au réseau et mis en cache si la réponse est un succès.
  - Tout le reste n'est pas intercepté : visites et formulaires Inertia, `/mcp`, `/oauth/*`, images de vivarium, manifest, icônes.

### Page hors ligne
- Route nommée `/offline`, accessible sans session et pendant l'installation de l'instance. Elle ne sert qu'au service worker : aucun lien n'y mène.
- Template Edge autonome, hors Inertia et Vite : CSS et logo (SVG) en ligne, aucun fichier externe, pour s'afficher sans réseau. Elle suit le thème clair ou sombre du système (`prefers-color-scheme`).
- Elle affiche le nom de l'application, « Pas de connexion », une phrase qui invite à vérifier la connexion, et un bouton « Réessayer » qui recharge la page demandée.
- Langue : celle de l'utilisateur connecté, sinon celle du navigateur (`Accept-Language`, `en` à défaut), comme les autres pages ([CONTEXT](../CONTEXT.md#instance-et-utilisateurs)). Les textes sont dans `resources/lang/{fr,en}`. La page est mise en cache dans la langue de la requête faite par le service worker à son installation, et le reste jusqu'à la version suivante.

### Erreur réseau pendant la navigation
- Une visite Inertia (lien, envoi de formulaire, rechargement partiel) qui échoue faute de réseau, sans réponse du serveur, affiche une **notification d'erreur** « Pas de connexion. Réessayez quand le réseau sera revenu. », avec le composant des notifications flash (`notification`). La page reste celle où l'on était. Exceptions : le chargement des suggestions de produits et de tâches du journal, et celui des suggestions d'espèces, échouent sans notification ([13](13-log.md#suggestions-de-produits), [tâches](13-log.md#suggestions-de-tâches), [17](17-population.md#ajouts-à-la-feature-09)) ; celui des semaines suivantes de l'agenda affiche « Pas de connexion » dans la liste ([15](15-routine.md#ajouts-à-la-feature-09)) ; un rechargement déclenché par la mise à jour en direct échoue sans notification ([16](16-live-updates.md#ajouts-à-la-feature-09)).
- Un formulaire garde sa saisie et redevient utilisable : renvoyer le formulaire suffit, sans rien ressaisir (relevé et entrée du journal compris, [13](13-log.md#ajouts-à-la-feature-09), et fenêtres d'un habitant, [17](17-population.md#ajouts-à-la-feature-09)).
- Une réponse d'erreur du serveur (422, 404, 500) suit le traitement habituel : ce n'est pas une erreur réseau.

### Session dans l'app installée
- La session reste celle de l'[architecture](../architecture.md#besoin--brique-adonis) : un cookie effacé à la fermeture du navigateur. Sur certains systèmes (iOS notamment), fermer l'app installée revient à fermer le navigateur : l'utilisateur doit se reconnecter à la réouverture, sauf s'il a coché **Se souvenir de moi** ([02](02-auth-profile.md#connexion)). Aucun comportement propre à l'app installée.

## Données
Aucune. Ni table ni colonne, rien en base.

## Routes et pages
| Méthode | Route | Action | Page |
|---|---|---|---|
| GET | `/sw.js` | `service_worker.show` | — (JavaScript) |
| GET | `/offline` | `offline.show` | template Edge `offline` (hors Inertia) |

`/manifest.webmanifest` et `/icons/*` sont des fichiers statiques, ajoutés aux `prefixes` de `config/static.ts`.

## Interface
- Page hors ligne décrite plus haut, utilisable au téléphone.
- Notification d'erreur réseau, avec le composant existant.
- Textes dans `resources/lang/{fr,en}`.

## Critères d'acceptation
- **PWA-1** `GET /manifest.webmanifest` répond 200 avec le type `application/manifest+json`, sans session et pendant l'installation de l'instance. Il contient `name`, `short_name`, `start_url` = `/`, `scope` = `/`, `display` = `standalone`, `background_color`, `theme_color`, et des icônes 192 et 512 `any` et 512 `maskable`. Chaque icône du manifest et `/icons/apple-touch-icon.png` répondent 200 avec le type `image/png`.
- **PWA-2** La page de connexion et le tableau de bord, rendus par le serveur (SSR), contiennent le lien vers le manifest, l'`apple-touch-icon` et les deux balises `theme-color` (thème clair et thème sombre).
- **PWA-3** `GET /sw.js` répond 200 avec `Content-Type: text/javascript` et `Cache-Control: no-cache`, sans session et pendant l'installation de l'instance (pas de redirection vers `/setup`). Son contenu nomme le cache avec la version de `package.json`.
- **PWA-4** `GET /offline` répond 200 sans session et pendant l'installation de l'instance. Avec `Accept-Language: fr-FR`, elle affiche « Pas de connexion » en français ; avec `Accept-Language: en-US`, en anglais ; pour un utilisateur connecté dont la langue est `en`, en anglais quel que soit `Accept-Language`. Elle ne charge aucun fichier externe : ni `<script src>`, ni `<link rel="stylesheet">`, ni image distante.

Le comportement du service worker et la notification d'erreur réseau s'exécutent dans le navigateur, hors de portée des tests fonctionnels (Japa, sans navigateur). Ils ne sont donc pas des critères d'acceptation : ils sont vérifiés à la main, selon la procédure ci-dessous, avant chaque publication qui modifie le service worker, `inertia/app.ts` ou la page hors ligne.

## Vérification manuelle
Sur un build de production (`node ace build`, puis le serveur construit), ouvert dans un navigateur Chromium avec les outils de développement :
1. **Installation** : l'onglet *Application* → *Manifest* ne signale aucune erreur, et le navigateur propose d'installer l'application. Installée, elle s'ouvre sans barre d'adresse, avec l'icône attendue.
2. **Enregistrement** : *Application* → *Service workers* montre `/sw.js` actif, scope `/`. *Cache storage* ne contient que `aquatracking-<version>`, avec `/offline` et des fichiers `/assets/*`, aucune page ni image de vivarium.
3. **Page hors ligne** : réseau coupé (*Network* → *Offline*), recharger une page affiche la page hors ligne, dans la langue attendue ; « Réessayer », réseau revenu, affiche la page demandée.
4. **Erreur réseau** : réseau coupé, ouvrir le formulaire de relevé déjà chargé, le remplir et l'envoyer : la notification « Pas de connexion » s'affiche et les valeurs restent dans le formulaire. Réseau revenu, renvoyer le formulaire crée le relevé.
5. **Mise à jour** : changer la version dans `package.json`, reconstruire et relancer, recharger la page : le nouveau service worker est actif sans autre action, et l'ancien cache a disparu.
6. **Téléphone** : sur Android (Chrome) et iOS (Safari), ajouter à l'écran d'accueil, vérifier l'icône (rognée correctement sur Android) et la couleur de la barre d'état en thème clair et sombre.
