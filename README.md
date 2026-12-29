# AquaTracking

Suivi des paramètres de vos aquariums, terrariums et paludariums : relevés rapides, historique et graphes. Application auto-hébergée.

La version **2.9** est livrée. La v2 est une réécriture complète (AdonisJS 7, Vue, PostgreSQL), qui succède à la 1.x.

## Fonctionnalités

- **Installation depuis le navigateur** : la première personne qui ouvre l'instance crée le compte administrateur.
- **Comptes sur invitation**, gérés par les administrateurs ; envoi d'emails optionnel (sans SMTP, les liens sont affichés pour être transmis à la main).
- **Vivariums** : aquariums, terrariums et paludariums, avec leurs caractéristiques, dessinés dans la forme de leur cuve avec leur photo ; archivage en lecture seule.
- **Paramètres suivis** par vivarium, choisis et ordonnés dans un catalogue (température, pH, nitrites, humidité…), préremplis selon le type de bac.
- **Relevés** saisis en quelques secondes depuis un téléphone, historique et correction.
- **Tableau de bord et graphes** de l'évolution de chaque paramètre.
- **Plages cibles et limites d'alerte** par paramètre : tuiles, graphes et accueil montrent ce qui est à surveiller ou hors limites.
- **Partage d'un bac** avec d'autres utilisateurs de l'instance, qui y saisissent leurs relevés.
- **Capteurs** : un appareil (thermomètre, sonde pH…), par exemple depuis Home Assistant, envoie ses valeurs à un bac sans saisie à la main.
- **Journal** de chaque bac : changements d'eau, compensations d'évaporation, ajouts de produit, entretiens, tailles et notes, saisis depuis la même fenêtre que les relevés.
- **Activité** de chaque bac : relevés, avec leur note, et entrées du journal réunis jour par jour, et mesures de capteur résumées par jour.
- **Photos** de chaque bac : une galerie rangée par mois, et jusqu'à 10 photos jointes à une entrée du journal (blessure, algues, guérison), hors de la galerie par défaut.
- **Rythme et péremption** de chaque paramètre : l'accueil, les tuiles et les graphes montrent ce qui est à mesurer et les valeurs trop anciennes pour s'y fier.
- **Routine et entrées prévues** : tâches récurrentes (« changer 15 L chaque dimanche ») et actions ponctuelles, réunies avec les paramètres à mesurer sur la page « À faire » de chaque bac et dans l'agenda de tous les bacs.
- **Mise à jour en direct** : une page ouverte suit sans rechargement les relevés d'un capteur, d'un membre ou d'un assistant et les tâches cochées depuis un autre appareil.
- **Population** de chaque bac : habitants, faune et flore, groupe d'une espèce ou individu nommé, dont le nombre suit les arrivées, naissances, morts et retraits notés au journal.
- **Habitants prévus** : un habitant attendu se prévoit avant son arrivée ou sa naissance, avec un nombre et une date ; il rejoint la population quand son arrivée est notée, et une arrivée moins nombreuse que prévu laisse le reste prévu.
- **Assistants IA** (Claude, ChatGPT…) branchés par un serveur MCP intégré : consulter ses bacs et saisir des relevés en conversation.
- **Application installable** sur l'écran d'accueil du téléphone.
- Interface en français et en anglais, affichage dans le fuseau horaire de chaque utilisateur.

## Installer

Une image Docker (`ghcr.io/aquatracking/app:2`, amd64 et arm64) et une base PostgreSQL 16 ou plus récente, derrière un reverse proxy HTTPS. Tout est décrit dans le [guide de déploiement](docs/deployment.md) : `compose.yml` d'exemple, variables d'environnement, sauvegarde, restauration et mises à jour.

## Documentation

- [Déploiement](docs/deployment.md)
- [Vision et périmètre](docs/vision.md)
- [Glossaire](docs/CONTEXT.md)
- [Architecture](docs/architecture.md)
- [Modèle de données](docs/data-model.md)
- [Décisions (ADR)](docs/adr/)
- [Specs des features](docs/features/)

## Développer

Installation locale, commandes et règles de contribution : voir [AGENTS.md](AGENTS.md).

## Licence

[MIT](LICENSE)
