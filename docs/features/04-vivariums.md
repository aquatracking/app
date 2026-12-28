# 04 — Vivariums

> La [refonte de l'interface](19-interface-redesign.md) a changé la navigation, les réglages, l'accueil et le tableau de bord. Cette page décrit ce qui est en place.

## Objectif
Permettre à chaque utilisateur de décrire ses bacs (aquariums, terrariums, paludariums), d'y associer une photo et d'archiver ceux qui ne sont plus en service.

## User stories
- En tant qu'utilisateur, je veux voir tous mes bacs en service sur la page d'accueil.
- En tant qu'utilisateur, je veux créer un bac en précisant son type, son eau ou son climat, sa taille et sa date de mise en service.
- En tant qu'utilisateur, je veux ajouter une photo de mon bac.
- En tant qu'utilisateur, je veux archiver un bac démonté sans perdre son historique.

## Règles métier

### Propriété
- Un vivarium appartient à un seul utilisateur. Toute action passe par `VivariumPolicy` : seul le propriétaire peut voir, modifier, archiver ou voir l'image. Sinon : 404 (on ne révèle pas l'existence du vivarium). Le partage ([11](11-sharing.md)) ouvre la consultation, les relevés et le journal ([13](13-log.md)) aux membres du vivarium ; un membre est refusé avec une notification sur les actions réservées au propriétaire.

### Accueil
- Liste des vivariums **en service**, triés par nom (avec ceux dont l'utilisateur est membre, ajoutés par [11](11-sharing.md)), sous forme de cartes : image (ou illustration par défaut selon le type), nom, type et profil (« Aquarium · eau de mer »), volume, bilan des mesures suivies (« N hors limites », « N à surveiller » ou « Tout est dans la cible », [10](10-target-ranges.md#accueil-04)), puis dernier envoi d'un capteur actif, dernier relevé ([06](06-measures.md)) et partage ([19](19-interface-redesign.md#accueil-04-14-15)). Les nombres d'éléments dus n'y sont pas : ils sont dans la liste « À faire ».
- À côté des cartes, ou au-dessus sur mobile, la liste « À faire » : une ligne par vivarium en service qui a des mesures suivies à mesurer ou périmées (ajoutée par [14](14-measure-schedule.md#accueil-04)), ou des tâches récurrentes et entrées prévues dues ([15](15-routine.md#accueil-04-14)).
- Lien « Bacs archivés (N) » s'il y en a, dans le menu `⋯` de l'en-tête (et toujours « Archivés » dans le sélecteur de bac). Sur mobile, ce menu contient aussi Agenda, Administration (administrateurs) et le compte.
- État vide : explication et bouton « Nouveau bac ».

### Création et modification
- Champs : type (aquarium / terrarium / paludarium), nom, description, type d'eau (si aquarium ou paludarium), climat (si terrarium ou paludarium), longueur / largeur / hauteur en cm, volume net en litres (une décimale au plus, jusqu'à 999 999,9 L, limite de la colonne `numeric(7,1)`), date de mise en service (défaut aujourd'hui, pas dans le futur ; « aujourd'hui » est la date locale dans le fuseau de l'utilisateur). En modification, cette règle ne s'applique que si la date change : après un changement de fuseau, la date enregistrée peut être « demain » dans le nouveau fuseau, et le vivarium reste modifiable tant qu'on ne touche pas à cette date.
- Le formulaire n'affiche que les champs qui correspondent au type choisi. Le serveur envoie, avec la liste des types, ceux qui ont un type d'eau et un climat, d'après la règle qu'il vérifie : le formulaire n'en a pas de copie.
- Sous le champ du volume net, une aide explique ce qu'il représente et comment l'obtenir : l'eau réellement contenue dans le bac, soit le volume brut moins le sol et le décor (souvent 10 à 25 % de moins) ; le plus fiable est de compter l'eau versée au remplissage.
- La longueur et la hauteur donnent sa forme à la cuve, ce qu'une aide indique sous les dimensions ([21](21-tank-shape-and-framing.md#forme-de-la-cuve-context)).
- Si les trois dimensions sont saisies et le volume vide, le formulaire propose le volume brut `L × l × H / 1000`, que l'utilisateur peut modifier. Il ne le propose pas s'il dépasse 999 999,9 L (seul cas : trois dimensions de 1000 cm, soit 1 000 000 L), puisque ce volume serait refusé.
- La date de mise en service ne peut pas être déplacée après une mesure existante : si la nouvelle date est postérieure à la date locale (fuseau de l'utilisateur) de la plus ancienne mesure (relevé ou capteur, [12](12-sensors.md)) ou entrée du journal ([13](13-log.md#ajouts-à-la-feature-04)), elle est refusée avec un message qui indique cette date. La règle ne s'applique que si la date de mise en service change : un vivarium dont la date enregistrée est déjà postérieure à celle de la plus ancienne mesure (la date locale de ce relevé peut reculer d'un jour quand l'utilisateur change de fuseau) reste modifiable tant qu'on ne touche pas à cette date. Règle ajoutée par [06](06-measures.md), qui crée les relevés, étendue au journal par [13](13-log.md).
- Le **type n'est plus modifiable** après création : le formulaire de modification ne l'envoie pas et le serveur ignore un type soumis. Le type d'eau et le climat le sont ; les changer ne modifie pas les mesures suivies ([05](05-tracked-measures.md), TRK-15). Le formulaire de modification montre le type d'eau et le climat enregistrés dès la page rendue par le serveur.
- À la création, les mesures suivies par défaut du profil sont ajoutées, dans la même transaction que le vivarium (ajouté par [05](05-tracked-measures.md), qui crée le catalogue et `tracked_measures`), puis l'utilisateur arrive sur le tableau de bord du vivarium.

### Navigation ([ADR 0009](../adr/0009-navigation-sidebar.md), [ADR 0017](../adr/0017-barre-du-bas-et-sections-regroupees.md))
- Les pages connectées ont une barre latérale sur desktop et, sur mobile dans un vivarium, une barre en haut et une barre en bas ([ui.md](../ui.md#ossature), [19](19-interface-redesign.md#navigation-04-adr-0017)). Le **sélecteur de bac** liste les vivariums **en service** de l'utilisateur (propriétaire ou membre, [11](11-sharing.md)), triés par nom, chacun avec sa mini-cuve et « type · profil · volume », le courant coché, puis « Archivés » et « Nouveau bac ». Il montre le vivarium ouvert, y compris archivé (avec un badge), ou « Choisir un bac » hors d'un vivarium. Choisir un bac garde la section ouverte. L'accueil est l'entrée « Accueil » du groupe global de la barre latérale ([15](15-routine.md#agenda-global-agenda)) et le ⌂ des pages sur mobile.
- Un vivarium a cinq sections : Tableau de bord, À faire ([15](15-routine.md)), Activité ([20](20-activity.md)), Population ([17](17-population.md)) et Réglages. **Réglages** réunit quatre pages, en onglets : Général (`/vivariums/:id/edit`), Paramètres ([05](05-tracked-measures.md)), Capteurs ([12](12-sensors.md)) et Partage ([11](11-sharing.md)). Général et Paramètres sont réservés au propriétaire et masqués sur un vivarium archivé ; l'entrée « Réglages » mène au premier onglet accessible.
- Sur desktop, la barre latérale se replie en icônes ; son état est gardé dans un cookie que le serveur lit pour rendre la page dans le même état.

### Tableau de bord
- La 04 crée la page `vivariums/show` avec son **en-tête** : image (ou illustration par défaut), nom, type et profil, description, volume, âge.
- Sur un vivarium archivé, chaque page du vivarium affiche un bandeau « archivé », avec « Désarchiver » pour le propriétaire.
- Les tuiles, les graphes et le relevé sont ajoutés par [05](05-tracked-measures.md), [06](06-measures.md) et [07](07-charts.md).

### Réglages
- La page `vivariums/edit` (section Réglages) regroupe, en sections : les informations du vivarium (formulaire de modification), son image, et une dernière section « Archiver le bac », confirmé par une fenêtre. Chaque section s'enregistre seule ; enregistrer les informations, changer ou retirer l'image ramène sur les Réglages, avec un message.

### Image
- Formats acceptés : JPEG, PNG, WebP, reconnus d'après le contenu du fichier et non son nom ; 15 Mo maximum. Le format est reconnu à la signature binaire du début du fichier : tout autre contenu (SVG, GIF, TIFF…) est refusé avec le même message qu'un fichier non reconnu, même nommé `.png`. `sharp` ne décode que ces trois formats : ses autres chargeurs (SVG avec librsvg, GIF, TIFF, HEIF…) sont bloqués au démarrage. Un fichier qui a le bon type mais ne se décode pas est refusé. (HEIC exclu : non décodé par les binaires standards de `sharp` ; les navigateurs mobiles convertissent généralement en JPEG à l'envoi.)
- Redimensionnée (côté le plus long 1600 px), convertie en WebP, métadonnées EXIF retirées (orientation appliquée avant).
- Stockée sur le disque Drive `vivariums` sous `<vivarium_id>/<uuid>.webp`. Remplacer ou retirer l'image supprime l'ancien fichier.
- L'ancienne image est lue, et la nouvelle enregistrée, avec le vivarium verrouillé : de deux remplacements simultanés, le second supprime le fichier du premier. Un nouveau fichier dont l'enregistrement échoue ou est refusé (vivarium supprimé ou archivé entre-temps) est supprimé. Aucun fichier sans vivarium ne reste sur le disque.
- Seul le motif de route `/vivariums/:id/image` lit un corps `multipart/form-data`, donc un fichier : `PUT` l'utilise, `DELETE` (même motif) n'en attend pas et un fichier qui lui serait envoyé est supprimé comme les autres. Les fichiers envoyés sont limités à 16 Mo en tout (les champs texte, eux, à 2 Mo). Le fichier envoyé est écrit dans le dossier temporaire du système avant tout contrôle, puis supprimé à la fin de la requête, qu'elle soit acceptée ou refusée (validation, image illisible, policy, vivarium archivé, jeton CSRF absent, fichiers de plus de 16 Mo). Sur les autres routes, un corps `multipart/form-data` n'est pas lu : aucun fichier n'est écrit ([architecture](../architecture.md#envois-de-fichiers)).
- Servie par une route protégée par la policy, avec cache navigateur (le nom de fichier change à chaque remplacement).
- Le propriétaire choisit la partie de l'image visible dans la cuve, son **cadrage** ([21](21-tank-shape-and-framing.md)), sans modifier le fichier. Remplacer ou retirer l'image l'efface.
- Si le fichier ne peut pas être chargé (absent du disque), les cartes et l'en-tête affichent l'illustration par défaut du type, comme sans image.

### Archivage
- Archiver : `archived_at = maintenant`. Le vivarium disparaît de l'accueil et apparaît dans « Archivés ».
- Un vivarium archivé reste consultable (tableau de bord, Activité, graphes) mais en **lecture seule** : pas de modification du vivarium (formulaire, image, cadrage), pas de relevé ni d'entrée du journal (création, modification, suppression), pas de modification des mesures suivies. Les boutons correspondants sont masqués et les routes refusent la requête : rien n'est modifié et le refus revient en notification sur la page précédente. Une modification du formulaire, de l'image ou du cadrage, un relevé ou une modification des mesures suivies envoyé au moment de l'archivage est refusé de même : sa transaction verrouille le bac (en écriture pour le formulaire, l'image et le cadrage, en lecture pour le reste) et revérifie qu'il n'est pas archivé, et l'archivage, qui écrit sur le bac, attend la fin des transactions en cours (VIV-18, VIV-19 ; [06](06-measures.md), MEA-30 ; [05](05-tracked-measures.md), TRK-14 ; [13](13-log.md), LOG-24 ; [21](21-tank-shape-and-framing.md), TNK-20). Un bandeau l'indique, avec le bouton « Désarchiver », seule action possible.

### Pas de suppression
- Un utilisateur ne peut pas supprimer un vivarium : l'archivage est le seul moyen de le retirer de l'accueil, y compris pour un bac créé par erreur.
- Les vivariums ne sont supprimés qu'avec le compte de leur propriétaire ([03-admin](03-admin.md)).

### Administration ([03](03-admin.md))
- La liste des utilisateurs de l'administration affiche le nombre de vivariums de chacun, compté dans la requête de la liste (pas de requête par utilisateur), sans aucune autre donnée de vivarium.
- Supprimer un compte (`UserAdministrationService.delete`) supprime aussi les fichiers images de ses vivariums, après la suppression en base.

## Données
`vivariums`, fichiers Drive. Les features suivantes y ajoutent `tracked_measures` (création des défauts, [05](05-tracked-measures.md)) et `measures` (lecture : date du dernier relevé sur les cartes, plus ancien relevé pour la date de mise en service, [06](06-measures.md)) et `log_entries` (lecture : plus ancienne entrée pour la date de mise en service, [13](13-log.md)).

## Routes et pages
| Méthode | Route | Action | Page |
|---|---|---|---|
| GET | `/` | `vivariums.index` | `vivariums/index` |
| GET | `/vivariums/archived` | `vivariums.archived` | `vivariums/archived` |
| GET/POST | `/vivariums/create`, `/vivariums` | `vivariums.create` / `store` | `vivariums/create` |
| GET | `/vivariums/:id` | `vivariums.show` (en-tête ; tuiles en [07](07-charts.md)) | `vivariums/show` |
| GET/PUT | `/vivariums/:id/edit`, `/vivariums/:id` | `vivariums.edit` / `update` (Réglages) | `vivariums/edit` |
| POST | `/vivariums/:id/archive` | `vivariums.archive` | — |
| POST | `/vivariums/:id/unarchive` | `vivariums.unarchive` | — |
| PUT | `/vivariums/:id/image` | `vivarium_images.update` | — |
| DELETE | `/vivariums/:id/image` | `vivarium_images.destroy` | — |
| GET | `/vivariums/:id/image/:filename` | `vivarium_images.show` | — |

Le paramètre `:id` est contraint au format UUID (`router.matchers.uuid()`) sur toutes les routes `/vivariums/:id…` de toutes les features : `/vivariums/archived` et `/vivariums/create` ne peuvent donc pas être confondues avec un vivarium.

## Critères d'acceptation
- **VIV-1** L'accueil liste uniquement les vivariums en service de l'utilisateur connecté.
- **VIV-2** Accéder au vivarium d'un autre utilisateur (page, modification, archivage, image) répond 404.
- **VIV-3** Créer un aquarium sans type d'eau est refusé ; créer un terrarium avec un type d'eau est refusé ; un paludarium exige les deux. Les pages de création et de modification reçoivent, pour chaque type, s'il a un type d'eau et un climat, selon cette même règle.
- **VIV-4** Une date de mise en service postérieure à la date du jour dans le fuseau de l'utilisateur est refusée ; la date du jour est acceptée. En modification, une date enregistrée inchangée est acceptée, même si elle est postérieure à la date du jour (changement de fuseau).
- **VIV-5** *Reporté en [05](05-tracked-measures.md), testé par TRK-4 et TRK-5.* Créer un vivarium crée les mesures suivies par défaut de son profil.
- **VIV-6** La modification ne permet pas de changer le type.
- **VIV-7** Une image valide est stockée en WebP de 1600 px maximum sans EXIF ; un fichier non image, d'un autre format que JPEG, PNG ou WebP (un SVG nommé `.png`, par exemple) ou de plus de 15 Mo est refusé.
- **VIV-8** Remplacer ou retirer l'image supprime l'ancien fichier du disque.
- **VIV-9** Archiver retire le vivarium de l'accueil et l'affiche dans « Archivés » ; désarchiver fait l'inverse.
- **VIV-10** Aucune route ne permet à un utilisateur de supprimer un vivarium.
- **VIV-11** Sur un vivarium archivé, la modification, le changement et le retrait de l'image sont refusés ; seul « Désarchiver » est accepté.
- **VIV-12** *Reporté en [06](06-measures.md), testé par MEA-21.* Déplacer la mise en service après la date locale de la plus ancienne mesure est refusé ; à cette date ou avant, c'est accepté. Une modification qui garde la date enregistrée est acceptée, même si cette date est postérieure au plus ancien relevé. Étendu aux entrées du journal par [13](13-log.md), testé par LOG-26.
- **VIV-13** ([ADM-8](03-admin.md)) Supprimer un utilisateur depuis l'administration supprime ses vivariums et leurs fichiers images ; la liste des utilisateurs affiche le nombre de vivariums de chacun. La suppression de ses mesures suivies et de ses mesures est testée par TRK-12 ([05](05-tracked-measures.md)) et MEA-22 ([06](06-measures.md)).
- **VIV-14** Un fichier qui a la signature de JPEG, PNG ou WebP mais ne se décode pas (un JPEG tronqué, par exemple) est refusé avec le message « image illisible », sans rien stocker.
- **VIV-15** Si le fichier de l'image manque sur le disque, la page du vivarium s'affiche et la route de l'image répond 404, ce qui fait afficher l'illustration par défaut par le navigateur. Le remplacement par l'illustration se fait dans le navigateur (erreur de chargement de l'image) : il est vérifié à la main, pas par les tests fonctionnels.
- **VIV-16** Aucun fichier envoyé ne reste dans le dossier temporaire : ni après une image acceptée, ni après un envoi refusé (fichier non image, image illisible, vivarium d'un autre utilisateur, vivarium archivé, requête sans session ni jeton CSRF), y compris quand un premier fichier est reçu avant qu'un second dépasse 16 Mo (413). Un corps `multipart/form-data` envoyé sur une autre route (création d'un vivarium) n'est pas lu et n'écrit aucun fichier.
- **VIV-17** Deux remplacements simultanés de l'image ne laissent sur le disque que le fichier de l'image enregistrée ; un remplacement dont l'enregistrement échoue (vivarium supprimé pendant qu'il attend) répond 404 et supprime son nouveau fichier.
- **VIV-18** Une modification du formulaire envoyée pendant l'archivage du bac, qui attend la fin de l'archivage, est refusée avec la notification « bac archivé », et rien n'est modifié.
- **VIV-19** Un remplacement ou un retrait de l'image envoyé pendant l'archivage du bac, qui attend la fin de l'archivage, est refusé avec la notification « bac archivé » : l'image enregistrée ne change pas et le nouveau fichier est supprimé du disque.
- **VIV-20** Le formulaire de modification rendu par le serveur (SSR) a comme choix le type d'eau et le climat enregistrés.
- **VIV-21** Les formulaires de création et de modification rendus par le serveur affichent, dans la langue de l'utilisateur, l'aide qui explique le volume net.
- **VIV-22** Les pages d'un utilisateur connecté reçoivent, pour le sélecteur de bac, ses vivariums en service, dont il est propriétaire ou membre, triés par nom : ni ceux d'un autre utilisateur, ni les archivés. Les pages sans session ne les reçoivent pas.
- **VIV-23** L'état de la barre latérale lu dans le cookie `sidebar_state` est transmis aux pages : repliée si le cookie vaut `false`, ouverte sinon (cookie absent ou autre valeur).
