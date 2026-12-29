# 21 — Forme de la cuve et cadrage de la photo

## Objectif
Montrer chaque bac tel qu'il est : un cube est un cube, un terrarium vertical est plus haut que large. La **cuve** prend la forme donnée par les dimensions du bac, et le propriétaire choisit la partie de la photo qu'on y voit. Aujourd'hui, toutes les cuves ont la même forme large, différente d'un écran à l'autre, et la photo y perd ses bords sans qu'on puisse rien y faire.

C'est la première de trois features sur les photos ; la galerie et les photos du journal suivent ([vision](../vision.md#vie-du-bac)).

## User stories
- En tant qu'utilisateur, je veux que la cuve de mon cube, ou de mon terrarium vertical, ait la forme de mon bac.
- En tant qu'utilisateur, je veux voir quel côté de mon bac est la longueur, la largeur ou la hauteur avant de les saisir.
- En tant que propriétaire, je veux caler ma photo sur les vitres de mon bac, sans la recouper dans une autre application.
- En tant que propriétaire, je veux régler ce cadrage une seule fois, pour tous les écrans.
- En tant que propriétaire, je veux revenir sur ce cadrage sans envoyer la photo à nouveau.

## Règles métier

### Forme de la cuve ([CONTEXT](../CONTEXT.md#vivariums))
- La forme est le rapport **longueur ÷ hauteur** du vivarium, vu de face. La largeur (profondeur) n'y entre pas.
- Elle est bornée **entre 0,6 et 3,3** : un bac plus étroit ou plus long est montré à la borne. Seul le dessin est borné, pas les dimensions enregistrées.
- Sans longueur ou sans hauteur, la forme est **9:4** (2,25), la même sur tous les écrans.
- Elle vaut pour la photo comme pour le dessin du type, en service comme archivé. Le dessin remplit la cuve en gardant son bas et son centre.
- Elle suit les dimensions : les modifier change la cuve partout au prochain chargement d'une page.

### Schéma des dimensions
Rien ne dit, dans un formulaire, quel côté est la longueur : inverser la longueur et la largeur donne une cuve qui n'a pas la forme du bac. Un **schéma** le montre au-dessus des champs, à la création comme à la modification.

- C'est le bac en perspective, sa face avant nommée « Face avant », avec le nom et la valeur de chaque dimension sur son arête. Il est à l'échelle des trois dimensions et suit la saisie.
- L'arête et le texte du champ qui a le focus sont mis en valeur.
- La face avant a la forme de la cuve, avec les mêmes bornes et la même forme par défaut. La profondeur est bornée elle aussi, de 0,3 à 3 fois le côté moyen de la face avant (racine carrée de longueur × hauteur) : les textes restent lisibles. Les valeurs écrites sont celles saisies.
- Un champ vide, ou dont la valeur serait refusée (hors de 1 à 1000 cm, décimale), n'a que son nom sur le schéma, et la proportion manquante est celle par défaut. Une valeur refusée reste signalée par son champ.
- Les proportions passent d'une forme à l'autre en 250 ms ; les textes changent tout de suite. Sans animation si le système demande de réduire les mouvements.
- Il fait 132 px de haut, dès le HTML du serveur, et ne répond ni au toucher ni au clavier.
- Il est ignoré des lecteurs d'écran : l'aide sous les champs, rattachée au groupe « Dimensions », dit la même chose. « La longueur et la hauteur sont celles de la face avant, la largeur est la profondeur. »
- Pas d'avertissement quand la largeur dépasse la longueur, ni de bouton pour les inverser : un tel bac existe, et le schéma suffit à voir l'erreur.

### Taille de la cuve
La cuve est **centrée** au-dessus de son meuble. Elle en prend toute la largeur, sauf si elle dépasse alors sa hauteur maximale : elle garde sa forme et devient plus étroite. Le plateau a toujours la largeur du meuble ; de chaque côté de la cuve, on voit le fond de la page. La lampe a la largeur de la cuve.

| Emplacement | Hauteur maximale | Remplit la largeur |
|---|---|---|
| Tableau de bord | la moitié de la largeur du meuble, mais au moins 240 px et au plus 400 px | sur un téléphone de 390 px, dès la forme 1,5 ; sur ordinateur, dès la forme 2 pour un meuble de 800 px au plus |
| Carte de l'accueil et des archivés, à partir de 1024 px | la moitié de la largeur de la carte | dès la forme 2 |
| Ligne compacte, en dessous de 1024 px | 84 px, pour 112 px de large | dès la forme 4:3 |

- À partir de 1280 px, le meuble du tableau de bord fait 764 px au plus : un bac deux fois plus long que haut (60 × 30, 100 × 50) le remplit. Entre 1024 et 1279 px, le bloc « À faire » passe dessous et le meuble peut être plus large : la limite de 400 px y garde les mesures à l'écran, et certains bacs laissent une marge.
- **Cartes** : l'espace réservé à la cuve a la même hauteur sur toutes, celle de la cuve la plus haute possible, lampe comprise. Les cuves y sont posées en bas : tous les meubles d'une rangée commencent à la même hauteur.
- **Lignes compactes** : la colonne de la cuve garde ses 112 px, les noms restent alignés. La hauteur de la ligne suit son contenu.
- La taille est connue dès le HTML du serveur : rien ne bouge au chargement, ni quand la photo arrive.
- La cuve de l'accueil vide a la forme 9:4.

### Mini-cuve
- Elle garde sa forme unique, dans toutes les listes : à sa taille, une forme propre à chaque bac ne se lirait pas et casserait l'alignement.
- Elle montre le **centre de ce que montre la cuve** : la plus grande partie du cadre, centrée, qui a la forme de la mini-cuve. Cela vaut aussi sans cadrage choisi : elle montre le centre du cadre par défaut, et non celui de la photo entière. Le rapport de la photo n'est pas nécessaire pour cela : une image aux proportions de la cuve, calée en bas, est coupée par la mini-cuve.
- Sans photo, son dessin ne change pas.

### Cadrage ([CONTEXT](../CONTEXT.md#photos))
- Le cadrage est la partie de la photo visible dans la cuve. Il a toujours la forme de la cuve ; on en choisit la **position** et la **taille** (le zoom).
- Chaque photo a **le sien** ([22](22-gallery.md)) ; celui de la photo de couverture vaut pour la cuve et la mini-cuve sur tous les écrans.
- C'est un réglage d'affichage : le fichier n'est pas modifié. On peut le changer sans limite et retrouver toute la photo.
- **Sans cadrage choisi**, on voit la plus grande partie de la photo qui a la forme de la cuve, centrée en largeur et calée en bas, comme avant. C'est le cas des photos déjà envoyées.
- Le cadre ne sort jamais de la photo : pas de bande vide. Il va de la plus grande taille possible à **six fois moins**.
- **Quand la forme change** (dimensions modifiées), le cadre garde son centre et sa hauteur, sauf si la photo ou le zoom ne le permettent pas. Le cadre affiché se calcule dans cet ordre : la hauteur est d'abord ramenée entre la plus grande possible pour la nouvelle forme et six fois moins, sans tenir compte du centre ; puis le centre est décalé, juste assez pour que le cadre tienne dans la photo. Un cadre près d'un bord est donc décalé, jamais réduit pour garder son centre. Le réglage enregistré ne change pas : revenir aux dimensions d'avant rend le cadrage d'avant.
- Changer de couverture ou revenir au dessin n'efface pas le cadrage : la photo le garde, et le retrouve si elle redevient la couverture.
- Si le fichier de la photo ne se charge pas, la cuve montre le dessin du type ([04](04-vivariums.md#image)), sans cadrage, à la forme du bac.

### Fenêtre « Cadrer la photo »
- S'ouvre par « **Cadrer** », à côté de la couverture dans Réglages, onglet Général, ou dans le menu de la couverture en plein écran, et **d'elle-même quand on choisit une couverture** qui n'a pas de cadrage enregistré ([22](22-gallery.md#photo-de-couverture)). La couverture est alors déjà enregistrée : « Annuler » la garde, sans cadrage.
- « Cadrer » est absent sans couverture, ou si son fichier ne se charge pas.
- La fenêtre montre la photo sous un cadre fixe, à la forme de la cuve ; ce qui est hors du cadre reste visible, assombri. On déplace et on agrandit la photo sous le cadre.
- Elle s'ouvre sur ce que montre la cuve : le cadrage enregistré, ou le cadrage par défaut.

| Geste | Effet |
|---|---|
| Glisser, à la souris ou au doigt | Déplacer |
| Pincer, molette, curseur, boutons « − » et « + » | Zoomer |
| Flèches, touches « + » et « − », la photo ayant le focus | Déplacer, zoomer |
| « Réinitialiser » | Revenir au cadrage par défaut |

- Sur téléphone, un geste commencé sur la photo ne fait ni défiler la page, ni bouger ou fermer la fenêtre.
- Le curseur, les boutons et la photo ont un nom pour les lecteurs d'écran, celui de la photo disant quelles touches utiliser.
- Un aperçu montre la mini-cuve, qui coupe davantage que la cuve.
- Pied : « Annuler » et « Enregistrer ». Enregistrer le cadrage par défaut, sans y avoir touché ou après « Réinitialiser », n'enregistre **aucun cadrage** et efface celui qui existait : la photo reste calée en bas si la forme change.
- Après enregistrement : retour sur la page d'où la fenêtre a été ouverte, Général ou la photo en plein écran, avec la notification « Cadrage enregistré ». Le focus revient à « Cadrer ».
- Dans Général, la photo est montrée avec son cadrage, à la forme de la cuve, sans lampe ni plateau.

### Qui peut faire quoi
- Seul le **propriétaire** cadre, avec la règle de la couverture (`VivariumPolicy.update`). Un membre voit le bac cadré ; sa requête est refusée avec la notification « Réservé au propriétaire du bac » ([11](11-sharing.md)).
- Sur un bac **archivé**, le cadrage est refusé comme le choix d'une couverture ([04](04-vivariums.md#archivage)), y compris s'il est archivé pendant l'envoi : le bac est verrouillé et relu avant d'écrire.

### Erreurs
- **Photo qui n'est plus la couverture, ou supprimée, entre-temps** (autre onglet, autre appareil) : rien n'est enregistré, retour sur la page précédente avec la notification « La photo a changé : recommencez le cadrage ». La requête désigne la photo cadrée par son identifiant, comparé sous verrou à celui de la couverture, avant de conclure à un fichier illisible.
- **Valeurs invalides** (hors bornes, incomplètes) : refusées par la validation, rien n'est enregistré.
- **Fichier absent ou illisible sur le disque** : rien n'est enregistré, notification « Cette photo ne peut pas être lue ». Effacer le cadrage n'a pas besoin du rapport : le fichier n'est pas lu, et l'effacement réussit même s'il manque.

### Hors périmètre
- Recouper la photo pour de bon à l'envoi, la galerie et le choix de la photo de couverture : [22](22-gallery.md).
- Un cadrage par écran ou par emplacement.
- Tourner, redresser ou retoucher la photo.
- Une cuve à l'échelle, où un grand bac serait dessiné plus grand qu'un petit.
- Une forme autre que rectangulaire (bac bombé, en L, hexagonal).
- Les assistants : aucun outil ne montre ni ne cadre la photo. La mise à jour en direct : la configuration d'un bac n'en fait pas partie ([16](16-live-updates.md)).

## Données
Quatre colonnes sur `photos` ([modèle de données](../data-model.md#photos)), créées sur `vivariums` et déplacées par la [22](22-gallery.md), nulles ensemble : `framing_x` et `framing_y` (centre du cadre), `framing_height` (sa hauteur), en fractions de la photo, et `framing_photo_ratio` (largeur ÷ hauteur de la photo).

- La **hauteur** est enregistrée, et non la largeur : la largeur se déduit de la forme du moment, ce qui donne la règle du changement de forme sans rien réécrire.
- Le rapport de la photo est nécessaire pour garder le cadre dans la photo dès le HTML du serveur. Le serveur le lit dans le fichier à l'enregistrement du cadrage ; il n'est jamais repris de la requête. Sans cadrage, il est inutile : les photos existantes ne demandent aucune reprise.
- Les pages reçoivent la forme et le cadrage par `VivariumTransformer`, dans toutes les variantes qui servent une cuve ou une mini-cuve, sélecteur et liste « À faire » compris. Les formulaires reçoivent les bornes de la forme et la forme par défaut, pour le schéma. Ces valeurs et le calcul du cadre affiché n'existent chacun qu'à un endroit.

## Routes et pages
| Méthode | Route | Action | Page |
|---|---|---|---|
| PUT | `/vivariums/:id/photos/:photoId/framing` | `photo_framings.update` | — |

Corps : `x`, `y` (de 0 à 1) et `height` (plus de 0, au plus 1), ou les trois nuls pour effacer le cadrage. La validation ne connaît pas la photo : des valeurs acceptées qui feraient sortir le cadre, ou dépasser le zoom maximal, sont ramenées dans les bornes à l'affichage.

Pages modifiées : `vivariums/index`, `vivariums/archived`, `vivariums/show`, `vivariums/create`, `vivariums/edit`, `agenda/index` et les pages qui portent le sélecteur de bac (mini-cuves), et `/dev/styleguide`, qui montre la cuve dans ses formes limites (0,6, cube, 2, 3,3, sans dimensions) et la mini-cuve d'une photo cadrée, ainsi que le schéma des dimensions.

## Critères d'acceptation

### Forme
- **TNK-1** Les pages reçoivent la forme longueur ÷ hauteur : 1 pour 40 × 40, 2 pour 60 × 30, quelle que soit la largeur ; 0,6 pour 30 × 90 ; 3,3 pour 200 × 40 ; 2,25 s'il manque la longueur ou la hauteur.
- **TNK-2** Le HTML du serveur donne cette forme à la cuve sur l'accueil, les archivés et le tableau de bord, avec une photo comme avec un dessin.
- **TNK-3** Modifier la longueur ou la hauteur change la forme reçue par les pages.
- **TNK-4** Les formulaires de création et de modification affichent, dans la langue de l'utilisateur, l'aide sur les dimensions, rattachée à leur groupe pour les lecteurs d'écran.

### Schéma des dimensions
- **TNK-23** Le HTML du serveur des formulaires de création et de modification contient le schéma, dans la langue de l'utilisateur : sans valeur et à la forme 9:4 à la création, avec les dimensions enregistrées à la modification.
- **TNK-24** Sa face avant a la forme de la cuve, bornes et forme par défaut comprises, quelle que soit la largeur.
- **TNK-25** `/dev/styleguide` montre le schéma vide, courant et dans ses proportions limites, avec chaque arête mise en valeur.

### Cadre affiché
- **TNK-5** Sans cadrage, le HTML du serveur montre la photo calée en bas et centrée en largeur.
- **TNK-6** Avec un cadrage, le cadre affiché a la forme de la cuve, le centre et la hauteur enregistrés.
- **TNK-7** Après un changement de forme, le cadre garde centre et hauteur si la photo et le zoom le permettent ; sinon sa hauteur est ramenée dans les bornes de la nouvelle forme, puis son centre décalé. Un cadre près d'un bord, assez petit pour la photo, est décalé sans être réduit ; un cadre au zoom maximal est agrandi si la nouvelle forme l'exige. Le cadrage enregistré ne change pas.
- **TNK-8** Des valeurs enregistrées qui dépassent la photo ou le zoom maximal donnent un cadre dans la photo et dans les bornes de taille.
- **TNK-9** La mini-cuve montre la partie centrale du cadre, à sa forme, pour une cuve plus large comme pour une cuve plus haute qu'elle, avec ou sans cadrage choisi.
- **TNK-10** Le sélecteur de bac, la liste « À faire » de l'accueil et l'agenda global reçoivent la forme et le cadrage de chaque bac, sans requête par bac.

### Enregistrer
- **TNK-11** Le propriétaire enregistre un cadrage : le centre, la hauteur et le rapport lu dans le fichier sont stockés, la notification s'affiche et le fichier de la photo est inchangé.
- **TNK-12** Un rapport de photo envoyé dans la requête est ignoré.
- **TNK-13** Envoyer les trois valeurs nulles efface le cadrage.
- **TNK-14** Un centre hors de 0 à 1, une hauteur nulle, négative ou supérieure à 1, ou une partie seulement des valeurs, est refusé sans rien enregistrer.
- **TNK-15** *Remplacé par la [22](22-gallery.md), testé par GAL-22 et GAL-23 : la photo garde son cadrage.*
- **TNK-16** Un cadrage envoyé pour une photo qui n'est plus la couverture, ou supprimée entre-temps, est refusé avec sa notification ; ni son cadrage ni celui de la couverture actuelle ne changent, y compris quand le changement est en cours au moment de l'envoi.
- **TNK-17** Si le fichier manque sur le disque, ou n'est pas une image lisible, le cadrage est refusé avec sa notification, sans erreur serveur.

### Accès
- **TNK-18** Le cadrage d'un bac d'un autre utilisateur répond 404 ; celui d'un membre est refusé avec la notification « Réservé au propriétaire du bac ». Rien n'est modifié.
- **TNK-19** Un membre reçoit la forme et le cadrage du bac partagé.
- **TNK-20** Sur un bac archivé, ou archivé pendant l'envoi, le cadrage est refusé avec la notification « bac archivé ».

### Interface
- **TNK-21** Général propose « Cadrer » si le bac a une couverture, et ne le propose pas sinon ; la photo y est montrée avec son cadrage, à la forme de la cuve.
- **TNK-22** `/dev/styleguide` montre la cuve dans ses formes limites et la mini-cuve d'une photo cadrée.

À vérifier **à la main**, dans un navigateur, les tests fonctionnels ne le pouvant pas : le schéma des dimensions pendant la saisie (échelle, arête du champ actif, animation, mouvements réduits, clavier du téléphone ouvert), les gestes de la fenêtre (souris, doigt, clavier), son ouverture après le choix d'une couverture jamais cadrée ([22](22-gallery.md)), l'enregistrement du cadrage par défaut, le dessin du type et l'absence de « Cadrer » quand le fichier de la photo ne se charge pas, l'alignement des meubles d'une rangée de cartes, et les hauteurs maximales à 390, 1024 et 1440 px.
