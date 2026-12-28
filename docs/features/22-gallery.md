# 22 — Galerie de photos

## Objectif
Garder l'histoire d'un bac en images : plusieurs photos par bac, rangées par mois dans une section « **Photos** », et une **photo de couverture** choisie parmi elles pour la cuve. Aujourd'hui, un bac n'a qu'une photo, et la remplacer efface la précédente.

C'est la deuxième de trois features sur les photos, après la forme de la cuve et le cadrage ([21](21-tank-shape-and-framing.md)) et avant les photos du journal ([23](23-log-photos.md)), qui ajoute ses règles pour une **photo jointe** à une entrée.

## User stories
- En tant qu'utilisateur, je veux ajouter plusieurs photos d'un coup depuis mon téléphone et les retrouver par mois.
- En tant qu'utilisateur, je veux voir une photo en plein écran, avec sa date et sa légende, et passer à la suivante.
- En tant que propriétaire, je veux changer la photo de la cuve sans perdre l'ancienne, ni son cadrage.
- En tant que membre, je veux ajouter mes photos au bac que nous partageons.
- En tant qu'utilisateur, je veux retirer une photo de la galerie sans la supprimer.
- En tant qu'utilisateur, je veux couper ce qui dépasse d'une photo avant de l'envoyer.

## Règles métier

### Photo ([CONTEXT](../CONTEXT.md#photos), [ADR 0019](../adr/0019-photos-table-unique-couverture-et-cadrage.md))
Un vivarium a autant de photos qu'on veut, sans quota. Chacune a :

| Donnée | Règle |
|---|---|
| **Date de prise de vue** | Un jour, sans heure. Obligatoire, jamais future dans le fuseau de l'utilisateur ; possible avant la mise en service. Celle d'une photo jointe suit son entrée ([23](23-log-photos.md#date)) |
| **Légende** | Facultative, 500 caractères au plus |
| **Auteur** | L'utilisateur qui l'a envoyée. Ne change jamais |
| **Dans la galerie** | Oui à l'ajout depuis Photos, modifiable ; non par défaut pour une photo jointe à une entrée ([23](23-log-photos.md#photo-jointe-context-adr-0019)). Une photo hors de la galerie est **masquée** |
| **Cadrage** | Celui de la [21](21-tank-shape-and-framing.md#cadrage-context), facultatif, propre à chaque photo |

- En modification, la règle « jamais future » ne s'applique que si la date change, comme pour la mise en service ([04](04-vivariums.md#création-et-modification)).
- Les photos sont rangées de la plus récente à la plus ancienne ; le même jour, la dernière envoyée d'abord.
- L'auteur s'affiche en plein écran (« Ajoutée par Léa Martin »), dans les mêmes cas que celui d'une entrée du journal ([13](13-log.md#auteur)) : bac partagé, ou photo d'un autre que celui qui regarde. Compte supprimé : « Ajoutée par : compte supprimé ».

### Page « Photos » (`/vivariums/:id/photos`)
- Sixième **section** d'un vivarium, entre Population et Réglages. Sur mobile, elle est dans la feuille « Plus », entre les deux mêmes entrées ; la barre du bas ne change pas. Changer de bac garde la section ouverte.
- La **cuve du tableau de bord** est un lien vers cette page, avec ou sans photo, y compris sur un bac archivé. La cuve des cartes de l'accueil ne change pas : la carte mène au bac.
- Les vignettes sont **carrées**, trois par rangée sur téléphone, davantage sur un écran large, sous le titre de leur mois (« Décembre 2026 »). Elles montrent le centre de la photo, sans tenir compte du cadrage. La couverture porte l'étiquette « Couverture ».
- Les photos arrivent par lots de 60 ; la suite se charge en défilant. Un lot commence après la dernière photo reçue, et non à un numéro de page : une photo ajoutée ou supprimée entre-temps ne fait ni doublon ni oubli. Défiler ne change pas l'adresse de la page.
- Une vignette a pour nom accessible sa légende ou, à défaut, « Photo du 12 décembre 2026 ».
- **Onglets** « Galerie » et « Masquées » (`?tab=hidden`), affichés s'il y a au moins une photo masquée, ou sur l'onglet « Masquées ». Tous ceux qui voient le bac voient les photos masquées.
- **Aide sur la couverture** : tant que la galerie a des photos mais que le bac n'a pas de couverture, le propriétaire lit sur l'onglet « Galerie » : « Pour montrer une photo dans la cuve, ouvrez-la et choisissez « Utiliser comme couverture ». »
- Action de la page : « **Ajouter des photos** », dans l'en-tête sur desktop, en bouton flottant sur mobile. Le « Ajouter » de la barre du bas ne propose pas de photo ; un relevé, une entrée ou une prévision créés depuis Photos y reviennent, sur le même onglet ([19](19-interface-redesign.md#routes-et-pages), UIX-13).

États vides :

| Cas | Texte |
|---|---|
| Aucune photo | « Aucune photo de ce bac », avec « Ajouter des photos » |
| Aucune photo, bac archivé | « Aucune photo de ce bac », sans action |
| Toutes les photos sont masquées | « Aucune photo dans la galerie », avec « Ajouter des photos », sauf si le bac est archivé |
| Onglet « Masquées » sans photo | « Aucune photo masquée » |

### Plein écran
- Toucher une vignette ouvre la photo entière sur toute la page, avec sa date, sa légende et, selon le cas, son auteur. Son adresse est `?photo=<id>` : elle s'ouvre directement, et le **retour du navigateur ferme** le plein écran et rend la grille à la même place.
- On passe à la photo précédente ou suivante de l'onglet, y compris au-delà des photos déjà chargées dans la grille. Aller d'une photo à l'autre n'ajoute pas d'étape au retour.
- Si `?photo=` désigne une photo de l'autre onglet, c'est l'onglet de la photo qui s'affiche, et qui reste à la fermeture.
- « Fermer » mène toujours à la grille, même quand la photo a été ouverte par un lien direct ; la grille commence alors au début de l'onglet.
- Après un changement de **date**, la photo reste ouverte, avec les voisines de sa nouvelle place, et la grille se recharge depuis le début. **Masquer**, remettre dans la galerie ou supprimer retire la photo de la grille, qui reste à la même place.

| Geste | Effet |
|---|---|
| Glisser à gauche ou à droite, flèches du clavier, boutons « Précédente » et « Suivante » | Changer de photo |
| Pincer, double appui, molette | Zoomer ; une fois agrandie, glisser déplace la photo |
| Échap, « Fermer », retour | Revenir à la grille, le focus sur la vignette de la photo, ou sur le titre de la page si elle n'est pas chargée |

- Un menu `⋯` porte les actions permises :

| Action | Présente si | Effet |
|---|---|---|
| Modifier | toujours | Fenêtre avec la date et la légende, la légende seule pour une photo jointe. « Photo modifiée » |
| Utiliser comme couverture | propriétaire ; photo de la galerie, qui n'est pas la couverture | « Photo de couverture choisie » |
| Cadrer | propriétaire ; couverture dont le fichier se charge | Fenêtre « Cadrer la photo » ([21](21-tank-shape-and-framing.md#fenêtre--cadrer-la-photo-)) |
| Revenir au dessin | propriétaire ; couverture | La photo reste dans la galerie. « La cuve montre de nouveau son dessin » |
| Masquer | photo de la galerie ; le propriétaire seul pour la couverture | Ferme le plein écran. « Photo masquée » |
| Remettre dans la galerie (« Ajouter à la galerie » pour une photo jointe) | photo masquée | Ferme le plein écran. « Photo remise dans la galerie » (« Photo ajoutée à la galerie ») |
| Supprimer | toujours ; le propriétaire seul pour la couverture | Confirmée ; ferme le plein écran. « Photo supprimée » |

- Sur un bac archivé, il n'y a pas de menu.
- Une photo jointe a un lien vers son entrée ([23](23-log-photos.md#plein-écran-depuis-photos)).

### Photo de couverture
- La couverture est la photo de la galerie que montrent la **cuve** et la **mini-cuve**. Un bac en a une au plus ; sans couverture, on voit le dessin de son type.
- C'est **toujours un choix du propriétaire** : aucune photo ne le devient d'office, pas même la première.
- En changer ne supprime rien : l'ancienne reste dans la galerie, avec son cadrage, et le retrouve si on la choisit à nouveau.
- Après « Utiliser comme couverture », la fenêtre « Cadrer la photo » s'ouvre **si la photo n'a pas de cadrage enregistré**. « Annuler » garde la couverture, avec le cadrage par défaut.
- Une photo masquée ne peut pas être la couverture : il faut d'abord la remettre dans la galerie.
- **Masquer ou supprimer la couverture** : le propriétaire est averti dans la confirmation que la cuve retrouvera son dessin. Masquer une autre photo est immédiat. Une photo masquée puis remise dans la galerie ne redevient pas couverture d'elle-même.
- Dans **Réglages, onglet Général**, la section « Photo » montre la couverture avec son cadrage, « Cadrer », « Revenir au dessin » et un lien « Choisir dans Photos ». Sans couverture : le dessin et ce lien. On n'y envoie plus de photo.

### Fenêtre « Ajouter des photos »
- « Ajouter des photos » ouvre le choix de fichiers de l'appareil, plusieurs à la fois, puis la fenêtre qui les liste. Chaque ligne a une vignette, la date, la légende, « **Recouper** » et « Retirer ».
- La **date** est préremplie depuis la date de prise de vue du fichier (EXIF), lue par le navigateur : le jour écrit par l'appareil, sans conversion de fuseau. Si le fichier n'en a pas, ou si elle est illisible ou future, c'est **aujourd'hui**, avec la mention « Pas de date utilisable dans le fichier : à vérifier », qui disparaît quand on modifie le champ. « Aujourd'hui » et « future » se jugent dans le fuseau du profil de l'utilisateur, comme sur le serveur, et non dans celui de l'appareil.
- Un fichier de plus de 15 Mo ou d'un autre format que JPEG, PNG ou WebP est signalé sur sa ligne dès le choix, et n'est jamais envoyé : on ne peut que le retirer. Le serveur refait ces contrôles.
- « **Envoyer** » envoie les photos **une par une**, avec la progression de chacune et du lot. Chaque photo est indépendante : une photo refusée n'arrête pas les suivantes.
- À la fin : les photos ajoutées quittent la liste et la grille se recharge. S'il ne reste rien, la fenêtre se ferme avec une seule notification, « 3 photos ajoutées ». Sinon, elle garde les autres, avec leur raison, et indique combien ont été ajoutées. Leurs date, légende et recoupage restent modifiables ; « Réessayer » remplace « Envoyer », et n'est présent que s'il reste une photo qui peut partir.
- Fermer la fenêtre pendant l'envoi demande confirmation : ce qui est envoyé reste et la grille se recharge, le reste est abandonné. Quitter, fermer ou recharger l'application pendant l'envoi déclenche l'avertissement du navigateur. Revenir à une autre page de l'application avec « Retour » arrête l'envoi sans avertissement : ce qui est envoyé reste, le reste est abandonné.
- Les doublons sont permis : rien ne compare deux photos.

### Recouper
- « Recouper » coupe la photo **pour de bon** avant l'envoi : ce qui est hors du rectangle n'est pas gardé. Ce n'est pas le cadrage, qui ne change que ce que montre la cuve et se modifie sans limite.
- La photo est immobile ; on tire les **bords et les coins d'un rectangle libre**, qu'on déplace aussi en entier. Une phrase le dit : « Ce qui est hors du rectangle ne sera pas gardé. »
- Au clavier, chaque coin prend le focus et les flèches le déplacent.
- Le rectangle fait au moins un dixième de la photo dans chaque sens. « Réinitialiser » le rend à la photo entière ; « Annuler » garde le précédent. La vignette de la ligne montre le résultat, et on peut recommencer jusqu'à l'envoi.
- La coupe est faite par le serveur, sur la photo déjà orientée. Une photo envoyée ne se recoupe plus.

### Fichiers
- Formats, reconnaissance par le contenu, décodeurs bloqués et limite de 15 Mo : ceux de la 04, inchangés ([04](04-vivariums.md#image)).
- Le serveur garde deux fichiers WebP, sans EXIF (orientation appliquée avant) : la **photo**, 2560 px au plus sur son côté le plus long, et une **vignette** carrée de 480 px au plus, prise au centre. Une petite photo n'est pas agrandie, sa vignette non plus : 200 px de côté pour une photo de 300 × 200. L'original n'est pas gardé.
- Ils sont sur le disque Drive `vivariums`, sous `<vivarium_id>/<photo_id>.webp` et `<vivarium_id>/<photo_id>-thumbnail.webp` : leur nom se déduit de la photo, aucune colonne ne le garde.
- Ils sont servis par des routes protégées par la policy, avec un cache navigateur privé et sans limite : le contenu d'une photo ne change jamais.
- La grille charge les vignettes ; le plein écran, la cuve et la mini-cuve, la photo.
- Si la vignette manque sur le disque, sa route sert la photo : c'est le cas des photos d'avant cette feature.
- Si la photo manque aussi : 404. La cuve montre le dessin du type, la grille une case neutre, le plein écran « Cette photo ne peut pas être lue ».
- Les fichiers sont écrits avant la transaction, et supprimés si elle échoue ou est refusée. Ceux d'une photo supprimée le sont après la validation. Aucun fichier sans photo ne reste sur le disque.

### Photos existantes
La migration reprend la photo de chaque bac sans perte ni travail à la main :
- elle devient une photo de la galerie et **la couverture** du bac, archivé compris, avec son cadrage ;
- sa date est son **jour d'envoi**, dans le fuseau du propriétaire, modifiable ensuite ; il est lu dans le nom du fichier, un UUIDv7 ;
- son auteur est le propriétaire, seul à pouvoir en envoyer une jusqu'ici ;
- le fichier garde son nom et sa taille (1600 px au plus), sans vignette.

### Qui peut faire quoi ([11](11-sharing.md))
| Action | Propriétaire | Membre |
|---|---|---|
| Voir les photos, masquées comprises | oui | oui |
| Ajouter des photos | oui | oui |
| Modifier la date et la légende de toute photo (la légende seule pour une photo jointe, [23](23-log-photos.md#date)) | oui | oui |
| Masquer, remettre dans la galerie, supprimer une photo, quel qu'en soit l'auteur, **sauf la couverture** | oui | oui |
| Masquer ou supprimer la couverture | oui | non |
| Choisir la couverture, la cadrer, revenir au dessin | oui | non |

- Toute route passe par `VivariumPolicy` : 404 pour un utilisateur qui n'est ni propriétaire ni membre. Les actions des membres ont la règle des relevés ; celles du propriétaire, `VivariumPolicy.update`. Un membre est refusé avec la notification « Réservé au propriétaire du bac ».
- Sur un **bac archivé**, un membre qui tente une action des routes réservées au propriétaire (couverture, cadrage) est refusé avec « Réservé au propriétaire du bac », qui passe avant, comme dans la [11](11-sharing.md). Masquer et supprimer sont ouverts aux membres : le refus est « bac archivé », même pour la couverture.
- Que la photo soit la couverture se vérifie **sous verrou du bac** : une photo choisie comme couverture pendant qu'un membre la masque ou la supprime est gardée, et le membre est refusé.
- **Bac archivé** : photos consultables, aucune action. Toute écriture est refusée avec la notification « bac archivé », y compris envoyée pendant l'archivage : la transaction verrouille le bac et revérifie qu'il n'est pas archivé, en lecture pour ajouter une photo ou modifier sa date et sa légende, en écriture pour le reste.

### Erreurs
| Cas | Effet |
|---|---|
| Fichier trop lourd, d'un autre format, illisible ; date, légende ou recoupage invalide | Cette photo est refusée, sa ligne dit pourquoi ; les suivantes partent |
| Connexion perdue pendant l'envoi | L'envoi s'arrête ; la photo en cours et les suivantes restent dans la fenêtre, avec « Réessayer ». La photo en cours a pu être enregistrée : réessayer peut alors la doubler |
| Bac archivé, accès retiré ou session expirée pendant l'envoi | L'envoi s'arrête : les suivantes échoueraient aussi. La fenêtre garde les photos restantes et dit pourquoi |
| Erreur du serveur pendant l'envoi | L'envoi s'arrête ; la fenêtre garde les photos restantes, avec « Une erreur est survenue » et « Réessayer » |
| `?photo=` désigne une photo qui n'existe pas ou plus, ou d'un autre bac, ou n'est pas un identifiant | La grille s'affiche, avec la notification « Cette photo n'existe plus » |
| Action sur une photo supprimée entre-temps | 404, comme une entrée du journal ; cadrage excepté ([21](21-tank-shape-and-framing.md#erreurs)) |
| Choisir comme couverture une photo masquée entre-temps | Refusé, notification « Cette photo est masquée : remettez-la d'abord dans la galerie » |

### Hors périmètre
- **Joindre une photo à une entrée du journal**, et montrer les photos aux **assistants** : ajoutés par la [23](23-log-photos.md). Une photo sans entrée n'apparaît pas dans Activité ([20](20-activity.md)).
- **Mise à jour en direct** ([16](16-live-updates.md)) : ajouter, modifier, masquer ou supprimer une photo n'est pas un changement au sens de la 16, et la page n'ouvre pas de flux.
- Tourner, redresser ou retoucher ; recouper une photo déjà envoyée ; formats de recoupage tout faits.
- Sélection multiple dans la grille, albums, recherche, étiquettes, commentaires.
- Vidéos, HEIC ; télécharger l'original, qui n'est pas gardé.
- Lieu de prise de vue : effacé avec l'EXIF, jamais lu.
- Quota ou affichage de la place occupée : le [déploiement](../deployment.md#sauvegarde) dit le poids à prévoir.

## Données
Table `photos` ([modèle de données](../data-model.md#photos)). Les colonnes `image_path` et `framing_*` quittent `vivariums`.

- La migration crée une ligne par `image_path` renseigné : l'identifiant de la photo est l'UUID du nom de fichier, ce qui garde le fichier valable. Elle ne touche à aucun fichier.
- Son `down` remet `image_path` et le cadrage depuis la couverture. Les autres photos sont perdues en base et leurs fichiers restent sur le disque.
- Les pages reçoivent l'identifiant, l'adresse et le cadrage de la couverture par `VivariumTransformer`, dans toutes les variantes qui servent une cuve ou une mini-cuve, sans requête par bac.
- Supprimer un vivarium, avec le compte de son propriétaire, supprime ses photos en cascade, puis ses fichiers ([03](03-admin.md)). Supprimer le compte d'un membre garde ses photos, sans auteur.

## Routes et pages
| Méthode | Route | Action | Page |
|---|---|---|---|
| GET | `/vivariums/:id/photos` (`?tab=hidden`, `?photo=<id>`) | `photos.index` | `photos/index` |
| POST | `/vivariums/:id/photos` | `photos.store` | — (JSON) |
| PUT | `/vivariums/:id/photos/:photoId` | `photos.update` | — |
| DELETE | `/vivariums/:id/photos/:photoId` | `photos.destroy` | — |
| PUT | `/vivariums/:id/photos/:photoId/gallery` | `photo_galleries.update` | — |
| PUT | `/vivariums/:id/photos/:photoId/framing` | `photo_framings.update` | — |
| GET | `/vivariums/:id/photos/:photoId/image` | `photo_files.show` | — |
| GET | `/vivariums/:id/photos/:photoId/thumbnail` | `photo_files.thumbnail` | — |
| PUT | `/vivariums/:id/cover` | `vivarium_covers.update` | — |
| DELETE | `/vivariums/:id/cover` | `vivarium_covers.destroy` | — |

`:photoId` est contraint au format UUID ; une photo qui n'appartient pas au vivarium de l'URL répond 404, sauf pour le cadrage, refusé avec sa notification pour toute photo qui n'est pas la couverture du bac ([21](21-tank-shape-and-framing.md#erreurs)). Les routes `/vivariums/:id/image…` disparaissent.

- **`photos.store`** reçoit **une** photo en `multipart/form-data` : `image`, `takenOn`, `caption` facultatif et, pour recouper, `cropX`, `cropY`, `cropWidth`, `cropHeight`, tous les quatre ou aucun, en fractions de la photo orientée (de 0 à 1, largeur et hauteur d'au moins 0,1, sans sortir de la photo). C'est la seule action qui répond en **JSON**, refus compris, et jamais par une redirection ni une page : la fenêtre envoie le lot sans changer de page, puis recharge la grille. Réponses ci-dessous. `/vivariums/:id/photos` remplace `/vivariums/:id/image` comme seul motif qui lit un fichier ([architecture](../architecture.md#envois-de-fichiers)).
- **`photo_galleries.update`** reçoit `inGallery`, **`vivarium_covers.update`** `photoId`, qui répond 404 si la photo n'existe pas dans le vivarium de l'URL. Demander l'état déjà en place réussit sans rien changer, y compris revenir au dessin sans couverture.
- La [23](23-log-photos.md#routes-et-pages) ajoute à `photos.store` les champs `logEntryId` et `inGallery`, et retire `takenOn` pour une photo jointe, à l'ajout comme dans `photos.update`, où il devient facultatif pour les autres : absent, la date ne change pas. `caption`, elle, est toujours envoyée à `photos.update`.
- **`photo_framings.update`** a le corps de la [21](21-tank-shape-and-framing.md#routes-et-pages).

| Réponse de `photos.store` | Cas | Suite du lot |
|---|---|---|
| 201 | Photo ajoutée | continue |
| 422 | Champ invalide, format refusé, image illisible, plus de 15 Mo | continue |
| 413 | Plus de 16 Mo, refusé avant la validation, avec le même message que « plus de 15 Mo » | continue |
| 401 | Session expirée, y compris quand c'est le jeton CSRF qui manque à cause d'elle | s'arrête |
| 403 | Bac archivé, y compris pendant l'envoi ; jeton CSRF invalide avec une session | s'arrête |
| 404 | Bac inexistant, ou accès retiré | s'arrête |

Chaque refus porte un message dans la langue de l'utilisateur.

Pages modifiées : `vivariums/show` (cuve en lien), `vivariums/edit` (section « Photo »), la navigation de toutes les pages d'un vivarium, et `/dev/styleguide` s'il montre un composant nouveau.

## Critères d'acceptation

### Page et navigation
- **GAL-1** La page Photos, rendue par le serveur (SSR), donne les photos de la galerie de la plus récente à la plus ancienne, sous le titre de leur mois dans la langue de l'utilisateur ; le même jour, la dernière envoyée d'abord. Une photo masquée n'y est pas.
- **GAL-2** Au-delà de 60 photos, la suite se charge par lots, sans doublon ni oubli, y compris quand une photo est ajoutée ou supprimée entre deux lots.
- **GAL-3** `?tab=hidden` donne les photos masquées, au propriétaire comme à un membre. Les onglets sont absents de la galerie quand aucune photo n'est masquée.
- **GAL-4** « Photos » est entre Population et Réglages dans la barre latérale rendue par le serveur, active sur sa page ; choisir un autre bac depuis Photos mène à ses photos.
- **GAL-5** La cuve du tableau de bord est un lien vers Photos, avec et sans couverture, et sur un bac archivé.
- **GAL-6** Chaque état vide a son texte ; « Ajouter des photos » est absent sur un bac archivé.
- **GAL-7** L'aide sur la couverture est donnée au propriétaire dont la galerie a une photo et le bac aucune couverture ; ni à un membre, ni sur un bac archivé, ni sans photo dans la galerie, ni avec une couverture.

### Plein écran
- **GAL-8** `?photo=` donne la photo, sa date, sa légende, et les photos précédente et suivante de son onglet, même hors du premier lot et après un changement de date ; la première et la dernière n'ont pas de voisine d'un côté.
- **GAL-9** `?photo=` d'une photo masquée ouvre l'onglet « Masquées ». Une photo inconnue, d'un autre bac, ou un `?photo=` qui n'est pas un UUID affiche la grille avec « Cette photo n'existe plus ».
- **GAL-10** L'auteur est donné sur un bac partagé, et pour une photo d'un autre ; il ne l'est pas au propriétaire d'un bac non partagé pour ses photos. Un compte supprimé donne « compte supprimé ».

### Ajouter
- **GAL-11** Un membre comme le propriétaire ajoute une photo : elle est dans la galerie, avec sa date, sa légende et son auteur, et n'est pas la couverture, même si c'est la première.
- **GAL-12** La photo stockée est en WebP, 2560 px au plus, orientée et sans EXIF ; sa vignette est un carré de 480 px. Rien n'est agrandi : une photo de 300 × 200 garde sa taille, avec une vignette de 200 px.
- **GAL-13** Un fichier de plus de 15 Mo, y compris de plus de 16 Mo, d'un autre format (un SVG nommé `.png`, par exemple) ou qui ne se décode pas est refusé en JSON avec son message, dans la langue de l'utilisateur, sans rien stocker.
- **GAL-14** Pour une photo sans entrée ([23](23-log-photos.md#date)), une date absente à l'ajout, invalide ou future dans le fuseau de l'utilisateur est refusée ; aujourd'hui et une date antérieure à la mise en service sont acceptées. Une légende de plus de 500 caractères est refusée ; vide, elle est enregistrée comme absente.
- **GAL-15** Avec un recoupage, la photo stockée est la partie demandée de l'image **orientée**, y compris pour un fichier que son EXIF fait tourner.
- **GAL-16** Un recoupage incomplet, de moins d'un dixième ou qui sort de la photo est refusé, sans rien stocker.
- **GAL-17** Un ajout dont l'enregistrement échoue ou est refusé (bac archivé ou supprimé entre-temps) ne laisse ni photo, ni fichier sur le disque, ni fichier temporaire.

### Modifier, masquer, supprimer
- **GAL-18** Modifier la date et la légende d'une photo sans entrée garde l'auteur, même par un autre utilisateur, et range la photo à sa nouvelle place. Une date enregistrée inchangée est acceptée même si elle est devenue future après un changement de fuseau.
- **GAL-19** Masquer une photo la retire de la galerie sans la supprimer ; la remettre l'y range à sa date.
- **GAL-20** Supprimer une photo supprime sa ligne et ses deux fichiers, et aucune autre photo.
- **GAL-21** Masquer ou supprimer la couverture, par le propriétaire, laisse le bac sans couverture ; les pages reçoivent le dessin. Remettre la photo dans la galerie ne la rend pas couverture.

### Couverture et cadrage
- **GAL-22** Choisir une couverture remplace la précédente, qui reste dans la galerie avec son cadrage et le retrouve si elle est choisie à nouveau.
- **GAL-23** Revenir au dessin laisse la photo dans la galerie, avec son cadrage ; sans couverture, il réussit sans rien changer.
- **GAL-24** Une photo masquée, y compris pendant l'envoi, est refusée comme couverture avec sa notification.
- **GAL-25** Deux choix de couverture simultanés laissent une seule couverture.
- **GAL-26** L'accueil, les archivés, le tableau de bord, l'agenda global et le sélecteur de bac reçoivent l'adresse et le cadrage de la couverture, sans requête par bac.
- **GAL-27** Général montre la couverture, « Cadrer », « Revenir au dessin » et le lien vers Photos ; sans couverture, seulement le dessin et le lien. Il n'a plus de champ de fichier.

### Accès
- **GAL-28** Un utilisateur qui n'est ni propriétaire ni membre reçoit 404 sur toutes les routes des photos, fichiers compris. Une photo d'un autre bac, désignée dans l'URL ou comme couverture, répond 404 (cadrage : refusé avec sa notification) et n'est ni modifiée ni supprimée, même si les deux bacs ont le même propriétaire.
- **GAL-29** Un membre modifie, masque et supprime la photo d'un autre. Il modifie aussi la date et la légende de la couverture. Choisir une couverture, revenir au dessin, cadrer, et masquer ou supprimer la couverture lui sont refusés avec « Réservé au propriétaire du bac », sans rien changer.
- **GAL-30** Une photo devenue couverture pendant qu'un membre la supprime ou la masque reste en place, et le membre est refusé.
- **GAL-31** Sur un bac archivé, ou archivé pendant l'envoi, chaque écriture est refusée avec « bac archivé », en JSON pour l'ajout ; un membre qui choisit une couverture, la cadre ou revient au dessin est refusé avec « Réservé au propriétaire du bac ». La page et les fichiers restent lisibles.

### Fichiers et reprise
- **GAL-32** La photo et la vignette sont servies avec un cache privé. Si la vignette manque, sa route sert la photo ; si la photo manque aussi, 404, et les pages s'affichent.
- **GAL-33** Après la migration, un bac qui avait une image a une photo : même fichier, couverture, dans la galerie, cadrage conservé, propriétaire pour auteur, jour d'envoi dans le fuseau du propriétaire pour date. Un bac sans image n'en a pas. Le `down` rend à chaque bac l'image et le cadrage de sa couverture.
- **GAL-34** Supprimer le compte du propriétaire supprime les photos de ses bacs et leurs fichiers ; supprimer celui d'un membre garde ses photos, sans auteur.
- **GAL-35** Un corps `multipart/form-data` envoyé ailleurs que sur `/vivariums/:id/photos` n'est pas lu et n'écrit aucun fichier.
- **GAL-36** Un ajout sans session, avec ou sans jeton CSRF, répond 401 en JSON ; avec une session mais un jeton invalide, 403 en JSON. Ni redirection, ni page.

À vérifier **à la main**, dans un navigateur et sur un téléphone, les tests fonctionnels ne le pouvant pas :
- la date lue dans une photo prise au téléphone (Android et iPhone), et la mention d'une photo reçue par messagerie ;
- un lot de dix photos : progression, une photo refusée au milieu, réseau coupé puis « Réessayer », fermeture pendant l'envoi ;
- « Recouper » à la souris, au doigt et au clavier, sur une photo en portrait, et la différence avec « Cadrer » ;
- « aujourd'hui » proposé dans le fuseau du profil, sur un appareil réglé sur un autre ;
- le plein écran : gestes, zoom, retour du téléphone, place dans la grille et focus à la fermeture, app installée comprise ;
- l'ouverture de « Cadrer » après le choix d'une couverture jamais cadrée, et non pour une couverture déjà cadrée ;
- « Photos » dans la feuille « Plus », active sur sa page ;
- la grille à 390, 1024 et 1440 px, dans les deux thèmes, et la case neutre d'un fichier absent.
