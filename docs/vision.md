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

## Features livrées

| # | Feature | Spec | Version |
|---|---|---|---|
| 1 | Installation : création du premier administrateur | [01-installation](features/01-installation.md) | 2.0.0 |
| 2 | Authentification, inscription par invitation, profil | [02-auth-profile](features/02-auth-profile.md) | 2.0.0 |
| 3 | Administration : utilisateurs et invitations | [03-admin](features/03-admin.md) | 2.0.0 |
| 4 | Vivariums : création, modification, image, archivage | [04-vivariums](features/04-vivariums.md) | 2.0.0 |
| 5 | Catalogue de types de mesure et mesures suivies | [05-tracked-measures](features/05-tracked-measures.md) | 2.0.0 |
| 6 | Mesures : relevé, historique, correction | [06-measures](features/06-measures.md) | 2.0.0 |
| 7 | Tableau de bord du vivarium et graphes | [07-charts](features/07-charts.md) | 2.0.0 |
| 8 | Assistants : serveur MCP et applications connectées | [08-mcp](features/08-mcp.md) | 2.1.0 |
| 9 | Application installable (PWA) | [09-pwa](features/09-pwa.md) | 2.1.0 |

Les features 1 à 7 forment le périmètre 2.0, implémenté dans cet ordre : chaque feature est livrable et testable seule.

Un assistant IA (Claude, ChatGPT) consulte les bacs et saisit des relevés au nom de l'utilisateur (« quel est mon dernier KH ? », « ajoute un relevé pH 7,2 »), depuis le web ou le téléphone. L'instance sert elle-même de serveur d'autorisation OAuth ([ADR 0008](adr/0008-serveur-oauth-integre-cimd.md)) ; les outils réutilisent les services métier ([architecture](architecture.md)).

L'instance s'installe sur l'écran d'accueil du téléphone et s'ouvre en plein écran, pour noter un relevé devant le bac. Sans réseau, une page l'indique, et un relevé qui n'a pas pu être envoyé reste dans le formulaire.

## Feuille de route

Features prévues, rangées par thème. **Pas d'ordre d'implémentation ni de version** : une feature reçoit le prochain numéro libre quand sa spec est écrite (`features/NN-*.md`), puis passe dans le tableau des features livrées. « Dépend de » indique seulement ce qui doit exister avant. Le modèle actuel ne doit bloquer aucune d'elles.

Chaque feature livre aussi ses outils MCP ([08](features/08-mcp.md)), au même titre que ses routes : un assistant qui a suivi un bac avec l'utilisateur doit pouvoir en tenir le journal, la population et la routine. La règle reste qu'un assistant ne supprime jamais rien.

### Vie du bac

- **Journal** : entrées datées d'un vivarium, en dehors des mesures. Chaque entrée appartient à une catégorie tirée d'un catalogue fixe (changement d'eau, ajout de produit, entretien, taille, note…) et a les champs propres à sa catégorie : volume d'un changement d'eau, produit et dose d'un ajout. Un changement d'eau s'affiche aussi en % du volume net du bac. Liste filtrable par catégorie. À trancher dans la spec : comment noter un relevé (« mesure tardive », « lecture instable ») sans entité relevé ([ADR 0006](adr/0006-releve-sans-entite.md)).
- **Journal sur les graphes** : les entrées apparaissent comme repères sur les graphes, filtrables par catégorie, pour relier une évolution à ce qui a été fait (« le pH a cessé de chuter après le nettoyage du filtre »). Dépend de : Journal.
- **Population** : les habitants du bac, faune et flore, chacun avec son espèce. Le nombre d'individus n'est pas saisi : il se calcule à partir des entrées du journal (ajout, mort, retrait). Un **comptage** remplace le nombre calculé par le nombre constaté et affiche l'écart (naissances, poissons disparus…). Un habitant peut être **non compté** (colonie de crevettes, guppys) : son nombre est une estimation, mise à jour par les comptages. Historique et graphe de la population et de la mortalité. À étudier : une API d'espèces pour l'autocomplétion, voire les plages de paramètres de chaque espèce. Dépend de : Journal.
- **Matériel** : l'équipement du bac (filtre, éclairage, chauffage…), avec son modèle. Ses entretiens (préfiltre, rotor) sont des entrées du journal qui le désignent. Dépend de : Journal, Routine et échéances.

### Mesures

- **Méthode de mesure** : chaque mesure manuelle peut indiquer sa méthode (bandelette, test en gouttes / réactif, appareil électronique), pour expliquer un écart entre deux méthodes sur un graphe. Méthode par défaut sur la mesure suivie, préremplie dans le relevé. Facultative ; les mesures d'un capteur n'en ont pas.
- **Mesures calculées** : types dérivés d'autres mesures (CO₂ depuis KH et pH, ammoniac libre depuis NH₃/NH₄⁺, pH et température, salinité depuis la conductivité, ratio NO₃/PO₄). Piste retenue : formule déclarée dans le catalogue (`derivedFrom` + calcul), valeur **calculée à la lecture** et non stockée, en associant les mesures d'entrée qui ont le même `measured_at` (tolérance temporelle à définir pour les capteurs). Un type dérivé peut être suivi (tuile, graphe) mais n'apparaît jamais comme champ du relevé. Stockage en `source = computed` seulement si les volumes de capteurs l'imposent.
- **Capteurs** : appareils qui envoient des mesures via une route JSON authentifiée par access token (abilities limitées à un vivarium). La colonne `measures.source` est déjà prévue. La requête de la mini-courbe ne plafonne pas le nombre de points (sans effet en saisie manuelle) : à revoir avec les capteurs, qui envoient des mesures à intervalles rapprochés.
- **Mise à jour en direct** du tableau de bord et des graphes quand une mesure arrive : SSE via `@adonisjs/transmit`, canal par vivarium autorisé par la policy, puis rechargement partiel Inertia des props concernées. Dépend de : Capteurs.

### Suivi

- **Plages cibles** : par mesure suivie, une **plage cible** (zone visée, ex. 25–26 °C) et des **limites d'alerte** (au-delà, problème, ex. 24 et 28 °C). Chaque borne est facultative. Tuile verte dans la plage cible, orange entre la plage cible et les limites, rouge au-delà ; bande de la plage cible sur le graphe. Les colonnes iront dans `tracked_measures`.
- **Routine et échéances** : des **tâches récurrentes** par vivarium (« changer 15 L chaque semaine », « rincer le préfiltre chaque mois »), chacune liée à une catégorie d'entrée du journal. Son échéance se calcule depuis la dernière entrée de cette catégorie : faire la tâche, c'est saisir l'entrée. La **péremption** des mesures produit le même genre d'échéance pour les tests : au-delà d'une durée propre à chaque type (température 1 jour, KH 1 semaine, nitrates 2 semaines), la dernière valeur n'est plus représentative ; durée par défaut dans le catalogue, peut-être ajustable par mesure suivie. Liste « à faire » sur l'accueil, effet sur la tuile à définir. Dépend de : Journal.
- **Notifications** : prévenir l'utilisateur d'une échéance dépassée ou d'une mesure hors des limites d'alerte (push de l'app installée, email si SMTP). Nécessite des tâches de fond (queue/scheduler, à choisir au moment venu). Dépend de : Plages cibles, Routine et échéances.

### Compte et instance

- **Changement d'email** : seulement si SMTP est configuré, avec un lien de confirmation envoyé à la nouvelle adresse (le changement ne s'applique qu'au clic). Sans SMTP, à voir : modification par un administrateur.
- **Sécurité du compte** : double authentification (TOTP), liste des sessions et « déconnecter tous les appareils ».
- **Export des données** : un utilisateur récupère ses vivariums et leur historique.
- **Hors ligne** : consulter les dernières pages vues sans réseau (cache de données propres à chaque utilisateur, à vider à la déconnexion), puis saisir des relevés hors ligne, envoyés à la reconnexion (file d'attente, conflits de minute, CSRF). L'application installable ([09](features/09-pwa.md)) ne met en cache que les assets et la page hors ligne.
- **Partage** d'un vivarium avec d'autres utilisateurs (table de membres), par exemple deux personnes d'un foyer qui entretiennent le même bac.

## Hors périmètre

- **Suppression d'un vivarium** : on archive. Si le besoin apparaît, une corbeille propre aux vivariums (récupérables 30 jours, puis purge), pas un soft delete généralisé.
- **Unités alternatives** (°F…) : elles toucheraient le catalogue, les bornes, les plages et les graphes. À rouvrir à la demande.
- **Valeurs approximatives** (« < 0,01 », « entre 14 et 21 ») : une mesure garde une valeur fixe ; l'utilisateur saisit la valeur qu'il retient.
- **Liste de courses et stock de consommables** : hors du suivi d'un bac.

## Versionnement

AquaTracking a connu une version stable publique : la **1.x** (application Flutter et serveur Express/Fastify). Les tentatives suivantes (Nuxt, Adonis 6) sont restées en 0.x. Cette refonte est donc la **v2** :

- `2.0.0-alpha.N` pendant le développement du périmètre 2.0 ;
- `2.0.0` quand les 7 features sont livrées ;
- semver ensuite. Les images Docker sont publiées sur GHCR (`ghcr.io/aquatracking/app`) et taguées `2`, `2.0`, `2.0.0` et `latest` ; une pré-version n'a que son propre tag. Chaque commit de `main` est aussi publié (tags `main` et `sha-<commit>`) pour l'intégration, jamais pour la production. Docker Hub pourra être ajouté plus tard.

Voir [ADR 0007](adr/0007-versionnement-v2.md).
