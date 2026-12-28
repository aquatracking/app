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
5. **Simple à héberger.** Pas de dépendance obligatoire au-delà de PostgreSQL ; tout fonctionne sans SMTP et sans fournisseur d'IA.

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
| 10 | Plages cibles et limites d'alerte | [10-target-ranges](features/10-target-ranges.md) | 2.2.0 |
| 11 | Partage d'un vivarium | [11-sharing](features/11-sharing.md) | 2.2.0 |
| 12 | Capteurs | [12-sensors](features/12-sensors.md) | 2.3.0 |
| 13 | Journal : entrées, suggestions, outils MCP | [13-log](features/13-log.md) | 2.4.0 |
| 14 | Rythme et péremption des mesures | [14-measure-schedule](features/14-measure-schedule.md) | 2.5.0 |
| 15 | Routine, entrées prévues et agenda | [15-routine](features/15-routine.md) | 2.5.0 |
| 16 | Mise à jour en direct | [16-live-updates](features/16-live-updates.md) | 2.6.0 |
| 17 | Population | [17-population](features/17-population.md) | 2.6.0 |
| 18 | Habitants prévus | [18-planned-inhabitants](features/18-planned-inhabitants.md) | 2.7.0 |
| 19 | Refonte de l'interface | [19-interface-redesign](features/19-interface-redesign.md) | 2.8.0 |
| 20 | Activité et note de relevé (première étape de la refonte) | [20-activity](features/20-activity.md) | 2.8.0 |

Les features 1 à 7 forment le périmètre 2.0, implémenté dans cet ordre : chaque feature est livrable et testable seule.

Un assistant IA (Claude, ChatGPT) consulte les bacs et saisit des relevés au nom de l'utilisateur (« quel est mon dernier KH ? », « ajoute un relevé pH 7,2 »), depuis le web ou le téléphone. L'instance sert elle-même de serveur d'autorisation OAuth ([ADR 0008](adr/0008-serveur-oauth-integre-cimd.md)) ; les outils réutilisent les services métier ([architecture](architecture.md)).

L'instance s'installe sur l'écran d'accueil du téléphone et s'ouvre en plein écran, pour noter un relevé devant le bac. Sans réseau, une page l'indique, et un relevé qui n'a pas pu être envoyé reste dans le formulaire.

Chaque paramètre suivi a une plage cible et des limites d'alerte : les tuiles, les graphes et l'accueil montrent d'un coup d'œil ce qui est à surveiller ou hors limites. Un bac se partage avec d'autres utilisateurs de l'instance, ses membres, qui y saisissent leurs relevés.

Un capteur (thermomètre, sonde pH…) envoie ses valeurs à un bac, par exemple depuis Home Assistant, sans saisie à la main : elles s'ajoutent aux tuiles et aux graphes, et une sonde défectueuse se repère et se corrige.

Chaque bac a un journal de ce qui lui a été fait, en dehors des mesures : changements d'eau, compensations d'évaporation, ajouts de produit, entretiens, tailles et notes, saisis depuis la même fenêtre que les relevés ou par un assistant, et relus par jour.

Chaque paramètre suivi a un rythme de mesure et une péremption : l'accueil, les tuiles et les graphes montrent ce qui est à mesurer et les valeurs trop anciennes pour dire quelque chose du bac. La routine d'un bac (tâches récurrentes) et ses entrées prévues, à faire une fois, rejoignent les paramètres à mesurer sur sa page « À faire » et dans l'agenda de tous les bacs ; une tâche se fait en saisissant une entrée du journal préremplie.

Une page ouverte se met à jour toute seule quand un bac change ailleurs : la tuile suit les envois d'un capteur, et le relevé d'un membre ou d'un assistant, ou la tâche cochée depuis un autre appareil, apparaît sur l'accueil, le tableau de bord, les graphes, la page « À faire » et l'agenda, sans recharger la page.

Chaque bac a sa population : ses habitants, faune et flore, un groupe d'une espèce ou un individu nommé, dont le nombre suit les arrivées, naissances, morts et retraits notés au journal, recalé par les comptages. Un habitant qui a quitté le bac reste consultable parmi les anciens habitants, une tâche de la routine peut porter sur lui, et un assistant tient la population comme le journal.

Un habitant attendu se prévoit avant son arrivée, ou sa naissance : sa fiche existe dès la prévision, il rejoint la population quand son arrivée est notée, et une arrivée moins nombreuse que prévu laisse le reste prévu.

La page « Activité » d'un bac réunit, jour par jour, ce qui a été mesuré et ce qui a été fait, et résume les mesures de capteur par jour ; un relevé peut porter une note. L'interface montre chaque bac par sa cuve, réserve la couleur aux problèmes et met les gestes courants dans une barre en bas de l'écran du téléphone.

## Feuille de route

Features prévues, rangées par thème. **Pas d'ordre d'implémentation ni de version** : une feature reçoit le prochain numéro libre quand sa spec est écrite (`features/NN-*.md`), puis passe dans le tableau des features livrées. « Dépend de » indique seulement ce qui doit exister avant. Le modèle actuel ne doit bloquer aucune d'elles.

Chaque feature livre aussi ses outils MCP ([08](features/08-mcp.md)), au même titre que ses routes : un assistant qui a suivi un bac avec l'utilisateur doit pouvoir en tenir le journal, la population et la routine. La règle reste qu'un assistant ne supprime jamais rien.

### Vie du bac

- **Nourrissage** : catégorie du journal propre à la terrariophilie surtout (proie, quantité, refus), écartée de la première version du journal comme plus complexe. Dépend de : [Journal](features/13-log.md).
- **Produits** (piste) : bibliothèque de produits par utilisateur (nom, concentration, dose habituelle) qui préremplit l'ajout de produit du journal. Rien qui relève du stock ni de l'achat. Dépend de : [Journal](features/13-log.md).
- **Journal sur les graphes** : les entrées et les [notes de relevé](features/20-activity.md#note-dun-relevé) apparaissent comme repères sur les graphes, les entrées filtrables par catégorie, pour relier une évolution à ce qui a été fait (« le pH a cessé de chuter après le nettoyage du filtre »). Dépend de : [Journal](features/13-log.md), et [Activité](features/20-activity.md) pour les notes de relevé.
- **Graphe de la population** : le nombre d'un habitant dans le temps, et les morts par période, sur sa page. Dépend de : [Population](features/17-population.md).
- **Transfert entre bacs** : déplacer des individus d'un bac à un autre en un geste (des alevins sortis d'un bac de maternité), au lieu d'un retrait dans l'un et d'une arrivée dans l'autre. Dépend de : [Population](features/17-population.md).
- **Catalogue d'espèces** : autocompléter l'espèce d'un habitant depuis une base de référence, avec ses noms courants en français et en anglais et son nom scientifique. Étude faite avec la [17](features/17-population.md) : aucune API n'est à la fois ouverte, sans clé et faite pour être appelée à chaque saisie. Piste retenue, un **import local** dans PostgreSQL du Catalogue of Life (taxonomie, CC BY, identifiants instables d'une version mensuelle à l'autre : garder le nom scientifique) restreint aux groupes utiles, enrichi des noms courants de Wikidata (CC0) ; iNaturalist (quotas, blocage possible) en appoint en ligne facultatif seulement. L'attribution CC BY s'affiche dans l'instance. Dépend de : [Population](features/17-population.md).
- **Matériel** : l'équipement du bac (filtre, éclairage, chauffage…), avec son modèle. Ses entretiens (préfiltre, rotor) sont des entrées du journal qui le désignent. Son installation se prévoit comme une **entrée prévue** ([15](features/15-routine.md)), comme une arrivée d'habitants ([18](features/18-planned-inhabitants.md)) ; reste à trancher si sa fiche existe dès la prévision, comme pour un habitant ([ADR 0016](adr/0016-habitant-prevu-fiche-des-la-prevision.md)), ou seulement à son installation. Une tâche récurrente pourra désigner un matériel. Rien qui relève de l'achat : ni prix, ni magasin, ni statut « commandé ». Dépend de : [Journal](features/13-log.md), [Routine et entrées prévues](features/15-routine.md).
- **Forme de la cuve et cadrage de la photo** : la cuve prend la forme du bac, et le propriétaire choisit la partie de la photo qu'on y voit. Spec écrite : [21](features/21-tank-shape-and-framing.md).
- **Galerie de photos** : plusieurs photos par bac, dans une sixième section « Photos », après Population, où mène aussi la cuve du tableau de bord. Décidé :
  - la **galerie** ne montre que les photos choisies pour être regardées, réglage propre à chaque photo ; grille par mois, plein écran, légende, date de prise de vue (préremplie depuis l'EXIF, effacé ensuite), jamais future, possible avant la mise en service ;
  - la **photo de couverture** est une photo de la galerie ; en changer ne supprime rien. L'image actuelle devient la première photo, avec son cadrage. Seul le propriétaire choisit la couverture, la cadre, la supprime ou la retire de la galerie (il est averti, et le bac retrouve son dessin) ; les membres font tout le reste ;
  - à l'envoi, on peut recouper librement une photo, pour de bon, ce qui est distinct du cadrage. Envoi une par une avec progression, 15 Mo par fichier, JPEG, PNG ou WebP ; 2560 px au plus et une miniature, original non gardé. Pas de quota : le [déploiement](deployment.md) dira le poids à prévoir ;
  - une photo de galerie n'apparaît pas dans Activité ; un bac archivé reste en lecture seule.

  Dépend de : Forme de la cuve et cadrage de la photo.
- **Photos du journal** : joindre jusqu'à 10 photos à une entrée, de toute catégorie, pour documenter une blessure, des algues ou une guérison, dont chaque étape est une nouvelle entrée. Décidé :
  - une photo jointe est **hors de la galerie** par défaut, on peut l'y ajouter ; elle a la date de son entrée et la suit ; depuis la galerie, un lien mène à l'entrée ;
  - supprimer une entrée garde ses photos de galerie et supprime les autres, avec leur nombre dans la confirmation ;
  - un **assistant** peut voir les photos, pas en ajouter : son droit de lecture les couvre, et l'écran de consentement le dira.

  Dépend de : Galerie de photos, [Journal](features/13-log.md).
- **Habitant sur toute entrée** : désigner un habitant sur une entrée de toute catégorie, et non seulement « habitants », pour retrouver sur sa page son histoire (blessure, traitement, guérison) et ses photos. Dépend de : [Population](features/17-population.md) ; Photos du journal pour les photos.
- **Comparaison avant / après** : deux photos d'un bac côte à côte, pour voir son évolution. Dépend de : Galerie de photos.
- **Photos d'un relevé** (piste) : joindre à un relevé la photo d'une bandelette ou d'un test. Dépend de : Photos du journal.
- **Conception** : préparer un bac avant sa mise en place. Un vivarium **en projet** n'a pas encore de date de mise en service et n'accepte ni relevé ni entrée du journal ; on y renseigne le bac (dimensions, volume), les habitants et le matériel prévus, les mesures suivies et leurs plages cibles. La mise en service ne convertit rien : les habitants et le matériel arrivent ensuite comme sur n'importe quel bac en service. Demandera une ADR : `started_on` devient facultatif pour un bac en projet, et « en service » ne veut plus dire seulement « non archivé ». Dépend de : [Habitants prévus](features/18-planned-inhabitants.md), Matériel, [Plages cibles](features/10-target-ranges.md).

### Mesures

- **Méthode de mesure** : chaque mesure manuelle peut indiquer sa méthode (bandelette, test en gouttes / réactif, appareil électronique), pour expliquer un écart entre deux méthodes sur un graphe. Méthode par défaut sur la mesure suivie, préremplie dans le relevé. Facultative ; les mesures d'un capteur n'en ont pas.
- **Mesures calculées** : types dérivés d'autres mesures (CO₂ depuis KH et pH, ammoniac libre depuis NH₃/NH₄⁺, pH et température, salinité depuis la conductivité, ratio NO₃/PO₄). Piste retenue : formule déclarée dans le catalogue (`derivedFrom` + calcul), valeur **calculée à la lecture** et non stockée, en associant les mesures d'entrée qui ont le même `measured_at` (tolérance temporelle à définir pour les capteurs). Un type dérivé peut être suivi (tuile, graphe) mais n'apparaît jamais comme champ du relevé. Stockage en `source = computed` seulement si les volumes de capteurs l'imposent.
- **Informations sur l'appareil** : un capteur transmet son modèle, son logiciel et sa version, affichés avec lui. Dépend de : [Capteurs](features/12-sensors.md).
- **Source sur le graphe** : distinguer sur un graphe les mesures d'un capteur (ligne) et les relevés (points), pour voir une sonde qui dérive par rapport aux tests. Dépend de : [Capteurs](features/12-sensors.md).
- **Silence d'un capteur** : signaler un capteur actif qui n'envoie plus rien depuis plus longtemps que son délai, en heures (un thermomètre muet depuis 2 heures). C'est une panne d'appareil, pas un test à refaire : le délai appartient au capteur, pas à la mesure suivie, et se règle sur la page Capteurs. Le capteur silencieux rejoint la liste « À faire » de l'accueil ([14](features/14-measure-schedule.md)). Dépend de : [Capteurs](features/12-sensors.md), [Rythme et péremption des mesures](features/14-measure-schedule.md).
- **Envoi différé** : un appareil qui garde ses mesures en mémoire pendant une coupure les envoie avec leur instant ; demande de revoir l'[ADR 0010](adr/0010-mesures-capteur-minute.md). Dépend de : [Capteurs](features/12-sensors.md).
- **Intégration Home Assistant** : composant HACS, **projet à part** (dépôt et publication propres), qui pousse les valeurs des entités choisies vers l'instance sans automatisation à écrire. Il se connecte par OAuth comme une application connectée ([ADR 0008](adr/0008-serveur-oauth-integre-cimd.md) : document CIMD publié par le projet, retour par `my.home-assistant.io`), ce qui lui permet de lister les vivariums à la configuration au lieu de demander un jeton et des identifiants. Il demande un droit d'accès propre, « envoyer des mesures de capteur » (mesures en `source = device`, sans toucher aux relevés manuels). Pourrait aussi exposer dans Home Assistant les dernières valeurs et les échéances. L'ADR 0008 sera précisée : la route générique garde ses jetons sans OAuth, l'intégration passe par OAuth. Dépend de : [Capteurs](features/12-sensors.md).

### Suivi

- **Notifications** : prévenir l'utilisateur d'une échéance atteinte (mesure à refaire, puis tâche récurrente) ou d'une mesure hors des limites d'alerte (push de l'app installée, email si SMTP). Nécessite des tâches de fond : `@adonisjs/queue` avec son adaptateur base de données (PostgreSQL, sans Redis) et son scheduler, plus `@adonisjs/lock` pour qu'une tâche ne tourne pas deux fois. Le package est expérimental et demande un processus worker à côté du serveur web : impact sur l'image Docker et le [déploiement](deployment.md). Les bilans du conseiller et les échéances s'appuieront sur la même mécanique. Aucune brique Adonis pour le push (Web Push) : à écrire avec une bibliothèque dédiée. Dépend de : [Plages cibles](features/10-target-ranges.md), [Rythme et péremption des mesures](features/14-measure-schedule.md) ; [Routine et entrées prévues](features/15-routine.md) pour les tâches récurrentes et les entrées prévues.
- **Passer une échéance** : dire qu'une échéance d'une tâche récurrente ne sera pas faite, volontairement (absence, inutile cette fois), avec un motif facultatif. L'échéance passe à la suivante sans entrée du journal, qui ne garde que ce qui a été fait au bac, et la tâche ne reste pas « en retard ». Demande de revoir l'[ADR 0013](adr/0013-routine-lien-explicite-recurrence-structuree.md) : l'échéance ne se calcule plus seulement depuis la dernière entrée liée. À trancher dans la spec : où l'on retrouve les échéances passées, et si l'on peut revenir sur un « passer ». Dépend de : [Routine et entrées prévues](features/15-routine.md).
- **Tâches conditionnelles** : une action déclenchée par une mesure plutôt que par le calendrier (« si le pH du matin est sous 6,8, doser X »). Dès qu'un relevé ou un capteur franchit le seuil, la tâche devient due et rejoint « À faire », sur le moment et dans l'application, sans attendre qu'un assistant passe. À trancher dans la spec : seuil propre à la tâche ou plage cible et limites d'alerte existantes ; ce qui la rend à nouveau non due (réalisation, retour dans la plage, nouvelle mesure) ; les valeurs d'un capteur, une par minute ; la combinaison avec une récurrence (un dosage quotidien fait seulement sous le seuil). Elle sera un déclencheur des Notifications quand elles existeront. Dépend de : [Routine et entrées prévues](features/15-routine.md), [Plages cibles](features/10-target-ranges.md), [Mise à jour en direct](features/16-live-updates.md).

### Conseiller IA

- **Conseiller** : une IA intégrée à l'instance, qui analyse d'elle-même les données d'un vivarium (mesures, journal, population, plages cibles) et en tire des conseils, là où l'assistant branché par MCP attend qu'on l'interroge. Elle produit un **bilan** périodique par vivarium, conservé et consultable, affiché sur le tableau de bord et envoyé par notification ; un bilan est un avis, pas un fait : il ne va pas dans le journal. On peut aussi lui demander un conseil depuis une tuile, un graphe ou un bac, sans que la réponse soit conservée. **Lecture seule** : elle conseille, l'utilisateur agit ; elle s'appuie sur les mêmes outils que le serveur MCP, en lecture. **Facultative** : l'administrateur configure un **fournisseur d'IA** (modèle local comme Ollama, recommandé pour la confidentialité, ou service en ligne) ; la spec choisira comment s'y brancher (API compatible OpenAI ou bibliothèque multi-fournisseurs) et vérifiera que les appels d'outils fonctionnent avec au moins un modèle local ; sans fournisseur, la feature est absente. Chaque utilisateur l'active dans son profil, qui affiche le fournisseur, et elle est **désactivée par défaut**. Peu utile tant que les données se limitent aux mesures. Dépend de : [Journal](features/13-log.md), [Population](features/17-population.md), [Plages cibles](features/10-target-ranges.md), Notifications.
- **Conseils sur les prévisions** : le conseiller commente un bac en projet (volume suffisant, compatibilité des espèces et de leurs paramètres, matériel) et les habitants prévus d'un bac en service, au regard de la population actuelle et des paramètres mesurés. Dépend de : Conseiller, [Habitants prévus](features/18-planned-inhabitants.md), Conception ; profitera du Catalogue d'espèces.

### Compte et instance

- **Changement d'email** : seulement si SMTP est configuré, avec un lien de confirmation envoyé à la nouvelle adresse (le changement ne s'applique qu'au clic). Sans SMTP, à voir : modification par un administrateur.
- **Sécurité du compte** : double authentification (TOTP, sans brique Adonis), liste des sessions et « déconnecter tous les appareils ». Le session tagging de `@adonisjs/session` liste et détruit les sessions d'un utilisateur, mais pas avec le store `cookie` actuel : passer au store `database`, ce qui lève aussi la [limite des sessions](architecture.md#besoin--brique-adonis) (une copie du cookie reste valide sans limite de durée).
- **Export des données** : un utilisateur récupère ses vivariums et leur historique.
- **Hors ligne** : consulter les dernières pages vues sans réseau (cache de données propres à chaque utilisateur, à vider à la déconnexion), puis saisir des relevés hors ligne, envoyés à la reconnexion (file d'attente, conflits de minute, CSRF). L'application installable ([09](features/09-pwa.md)) ne met en cache que les assets et la page hors ligne.
- **Transfert de propriété** : le propriétaire d'un vivarium partagé le donne à l'un de ses membres, par exemple avant la suppression de son compte, qui supprime aujourd'hui le vivarium pour ses membres aussi. Dépend de : [Partage](features/11-sharing.md).
- **Auteur des relevés** : sur un vivarium partagé, savoir qui a saisi chaque mesure et l'afficher dans l'historique. À trancher dans la spec : un relevé n'est pas une entité ([ADR 0006](adr/0006-releve-sans-entite.md)) et peut mêler plusieurs auteurs (saisir la même minute le complète) ; dire si une correction change l'auteur ou s'ajoute comme « modifié par ». Les mesures existantes n'auront pas d'auteur. Dépend de : [Partage](features/11-sharing.md).

## Hors périmètre

- **Suppression d'un vivarium** : on archive. Si le besoin apparaît, une corbeille propre aux vivariums (récupérables 30 jours, puis purge), pas un soft delete généralisé.
- **Unités alternatives** (°F…) : elles toucheraient le catalogue, les bornes, les plages et les graphes. À rouvrir à la demande.
- **Valeurs approximatives** (« < 0,01 », « entre 14 et 21 ») : une mesure garde une valeur fixe ; l'utilisateur saisit la valeur qu'il retient.
- **Liste de courses et stock de consommables** : hors du suivi d'un bac.
- **Plages de paramètres par espèce** (température, pH, dureté, humidité conseillés pour une espèce) : aucune source ouverte et réutilisable ne les donne. FishBase n'en a que pour les poissons, souvent mesurées en milieu naturel, sous licence non commerciale ; rien pour les invertébrés, les plantes ni les terrariums. L'utilisateur règle ses plages cibles ([10](features/10-target-ranges.md)). À rouvrir si une telle source apparaît.

## Versionnement

AquaTracking a connu une version stable publique : la **1.x** (application Flutter et serveur Express/Fastify). Les tentatives suivantes (Nuxt, Adonis 6) sont restées en 0.x. Cette refonte est donc la **v2** :

- `2.0.0-alpha.N` pendant le développement du périmètre 2.0 ;
- `2.0.0` quand les 7 features sont livrées ;
- semver ensuite. Les images Docker sont publiées sur GHCR (`ghcr.io/aquatracking/app`) et taguées `2`, `2.0`, `2.0.0` et `latest` ; une pré-version n'a que son propre tag. Chaque commit de `main` est aussi publié (tags `main` et `sha-<commit>`) pour l'intégration, jamais pour la production. Docker Hub pourra être ajouté plus tard.

Voir [ADR 0007](adr/0007-versionnement-v2.md).
