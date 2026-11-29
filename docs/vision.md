# Vision — AquaTracking 2.0

## Le problème

Un aquariophile ou un terrariophile mesure régulièrement les paramètres de ses bacs (température, pH, nitrites, humidité…). Ces relevés finissent sur un carnet, un tableur ou nulle part. Résultat : impossible de voir une dérive lente, de corréler un problème avec une évolution, ou de savoir quand le dernier test a été fait.

AquaTracking permet de **noter ses relevés en quelques secondes et de visualiser leur évolution dans le temps**, pour chacun de ses vivariums.

## Pour qui

- Des passionnés qui possèdent un ou plusieurs vivariums (aquarium, terrarium, paludarium).
- L'application est **auto-hébergée** : une instance sert un foyer, un club ou un petit groupe d'amis. L'inscription se fait **sur invitation** d'un administrateur.
- Distribution : une image Docker et une base PostgreSQL. L'envoi d'emails est optionnel.

## Principes

1. **Saisir doit être plus rapide que sur un carnet.** Un relevé = une date et quelques valeurs, sur un seul écran, utilisable au téléphone.
2. **Livrer le cœur avant le reste.** Les tentatives précédentes ont refait les fondations sans atteindre l'historique ni les graphes. Le périmètre 2.0 s'arrête volontairement aux graphes.
3. **Utiliser le framework plutôt que le contourner.** AdonisJS 7 fournit l'essentiel (auth, validation, autorisations, typage de bout en bout) : on suit ses conventions.
4. **Lisible par un humain comme par une IA.** Conventions standard, glossaire partagé (`CONTEXT.md`), décisions écrites (`adr/`), specs avec critères d'acceptation testables.
5. **Simple à héberger.** Pas de dépendance obligatoire au-delà de PostgreSQL ; tout fonctionne sans SMTP.

## Périmètre 2.0

| # | Feature | Spec |
|---|---|---|
| 1 | Installation : création du premier administrateur | [01-installation](features/01-installation.md) |
| 2 | Authentification, inscription par invitation, profil | [02-auth-profile](features/02-auth-profile.md) |
| 3 | Administration : utilisateurs et invitations | [03-admin](features/03-admin.md) |
| 4 | Vivariums : création, modification, image, archivage | [04-vivariums](features/04-vivariums.md) |
| 5 | Catalogue de types de mesure et mesures suivies | [05-tracked-measures](features/05-tracked-measures.md) |
| 6 | Mesures : relevé, historique, correction | [06-measures](features/06-measures.md) |
| 7 | Tableau de bord du vivarium et graphes | [07-charts](features/07-charts.md) |

L'ordre est celui de l'implémentation : chaque feature est livrable et testable seule.

## Après la 2.0

Features développées après la 2.0, publiées dans une version à définir.

| # | Feature | Spec |
|---|---|---|
| 8 | Assistants : serveur MCP et applications connectées | [08-mcp](features/08-mcp.md) |
| 9 | Application installable (PWA) | [09-pwa](features/09-pwa.md) |

Un assistant IA (Claude, ChatGPT) consulte les bacs et saisit des relevés au nom de l'utilisateur (« quel est mon dernier KH ? », « ajoute un relevé pH 7,2 »), depuis le web ou le téléphone. L'instance sert elle-même de serveur d'autorisation OAuth ([ADR 0008](adr/0008-serveur-oauth-integre-cimd.md)) ; les outils réutilisent les services métier ([architecture](architecture.md)).

L'instance s'installe sur l'écran d'accueil du téléphone et s'ouvre en plein écran, pour noter un relevé devant le bac. Sans réseau, une page l'indique, et un relevé qui n'a pas pu être envoyé reste dans le formulaire.

## Hors périmètre (le modèle ne doit pas les bloquer)

- **Seuils et alertes** : min/max par mesure suivie, tuiles colorées, alertes email. Les seuils iront dans `tracked_measures`. Nécessitera des tâches de fond (queue/scheduler, à choisir au moment venu).
- **Péremption des mesures** : au-delà d'une durée propre à chaque type (ex. température 1 jour, KH 1 semaine, nitrates 2 semaines), la dernière valeur n'est plus considérée comme représentative. Durée par défaut dans le catalogue, peut-être ajustable par mesure suivie (colonne dans `tracked_measures`). Effet sur la tuile à définir (valeur grisée « à refaire » ou masquée) ; pourra aussi alimenter des rappels de test.
- **Capteurs** : appareils qui envoient des mesures via une route JSON authentifiée par access token (abilities limitées à un vivarium). La colonne `measures.source` est déjà prévue. La requête de la mini-courbe ne plafonne pas le nombre de points (sans effet en saisie manuelle) : à revoir avec les capteurs, qui envoient des mesures à intervalles rapprochés.
- **Journal** : maintenance (changement d'eau, nettoyage, ajout de produit), population (poissons, plantes, reptiles), notes. Piste : une table d'événements datés par vivarium.
- **Mesures calculées** : types dérivés d'autres mesures (CO₂ depuis KH et pH, ammoniac libre depuis NH₃/NH₄⁺, pH et température, salinité depuis la conductivité, ratio NO₃/PO₄). Piste retenue : formule déclarée dans le catalogue (`derivedFrom` + calcul), valeur **calculée à la lecture** et non stockée, en associant les mesures d'entrée qui ont le même `measured_at` (tolérance temporelle à définir pour les capteurs). Un type dérivé peut être suivi (tuile, graphe) mais n'apparaît jamais comme champ du relevé. Stockage en `source = computed` seulement si les volumes de capteurs l'imposent.
- **Mise à jour en direct** du tableau de bord et des graphes quand une mesure arrive (utile surtout avec les capteurs) : SSE via `@adonisjs/transmit`, canal par vivarium autorisé par la policy, puis rechargement partiel Inertia des props concernées.
- **Suppression d'un vivarium** : pas prévue, on archive. Si le besoin apparaît, une corbeille propre aux vivariums (récupérables 30 jours, puis purge), pas un soft delete généralisé.
- **Changement d'email** : seulement si SMTP est configuré, avec un lien de confirmation envoyé à la nouvelle adresse (le changement ne s'applique qu'au clic). Sans SMTP, à voir : modification par un administrateur.
- **Hors ligne** : consulter les dernières pages vues sans réseau (cache de données propres à chaque utilisateur, à vider à la déconnexion), puis saisir des relevés hors ligne, envoyés à la reconnexion (file d'attente, conflits de minute, CSRF). L'application installable ([09](features/09-pwa.md)) ne met en cache que les assets et la page hors ligne.
- **Partage** d'un vivarium avec d'autres utilisateurs (table de membres).
- Double authentification (TOTP), sessions multiples et « déconnecter tous les appareils », export des données, unités alternatives (°F…).

## Versionnement

AquaTracking a connu une version stable publique : la **1.x** (application Flutter et serveur Express/Fastify). Les tentatives suivantes (Nuxt, Adonis 6) sont restées en 0.x. Cette refonte est donc la **v2** :

- `2.0.0-alpha.N` pendant le développement du périmètre 2.0 ;
- `2.0.0` quand les 7 features sont livrées ;
- semver ensuite. Les images Docker sont publiées sur GHCR (`ghcr.io/aquatracking/app`) et taguées `2`, `2.0`, `2.0.0` et `latest` ; une pré-version n'a que son propre tag. Chaque commit de `main` est aussi publié (tags `main` et `sha-<commit>`) pour l'intégration, jamais pour la production. Docker Hub pourra être ajouté plus tard.

Voir [ADR 0007](adr/0007-versionnement-v2.md).
