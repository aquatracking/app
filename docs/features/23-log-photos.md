# 23 — Photos du journal

## Objectif
Joindre des photos à une entrée du journal, pour documenter une blessure, des algues, une taille ou une guérison, sans les mêler à la galerie ; et laisser les assistants voir les photos d'un bac.

C'est la troisième des features sur les photos, après la forme de la cuve ([21](21-tank-shape-and-framing.md)) et la galerie ([22](22-gallery.md)).

## User stories
- En tant qu'utilisateur, je veux joindre à une entrée les photos que je viens de prendre, au moment où je l'écris ou plus tard.
- En tant qu'utilisateur, je veux suivre une guérison en ajoutant une entrée à chaque étape, avec ses photos, et les revoir dans Activité.
- En tant qu'utilisateur, je veux parcourir la galerie sans tomber sur des blessures ou des algues, mais y mettre la photo d'une belle arrivée.
- En tant qu'utilisateur, je veux retrouver, depuis une photo, l'entrée qui l'explique.
- En tant qu'utilisateur, je veux montrer une photo à mon assistant pour lui demander son avis.

## Règles métier

### Photo jointe ([CONTEXT](../CONTEXT.md#photos), [ADR 0019](../adr/0019-photos-table-unique-couverture-et-cadrage.md))
Une **photo jointe** est une photo du bac liée à une entrée de son journal. C'est une photo comme les autres ([22](22-gallery.md)) : mêmes formats, mêmes fichiers, légende, auteur et droits, avec ces règles en plus.

- Une entrée a **10 photos au plus**, quelle que soit sa catégorie, « habitants » comprise. Changer la catégorie de l'entrée garde ses photos.
- On ne joint que de **nouvelles photos**, envoyées pour cette entrée. Une photo déjà envoyée ne se joint pas, une photo jointe ne se détache pas et ne change pas d'entrée : pour l'enlever de l'entrée, on la supprime.
- L'entrée et la photo sont toujours du **même bac** ; la base le garantit.
- Elle est **hors de la galerie** à l'ajout, sauf choix contraire, et peut y être mise ou en être retirée ensuite. Hors de la galerie, elle est **masquée** comme toute autre et se trouve dans l'onglet « Masquées » de Photos.
- Dans la galerie, elle peut devenir la couverture, avec les règles de la 22.
- Les photos d'une entrée sont rangées dans l'ordre de leur envoi.

### Date
- La date de prise de vue d'une photo jointe est le **jour de son entrée**. Elle ne se saisit ni ne se modifie ; la date du fichier (EXIF) n'est pas lue.
- Ce jour est pris dans le fuseau de l'utilisateur qui envoie la photo. Si l'entrée a déjà des photos, la nouvelle prend leur date : les photos d'une entrée ont toujours la même.
- Changer la **date ou l'heure** de l'entrée donne à toutes ses photos le nouveau jour, dans le fuseau de celui qui la modifie, dans la même transaction. Si l'instant de l'entrée ne change pas, la date des photos non plus, même si un autre fuseau y verrait un autre jour.
- La règle « jamais future » de la 22 ne s'applique pas à cette date : l'entrée a déjà ses propres règles ([13](13-log.md#champs)), et son jour peut être demain pour un membre d'un autre fuseau.
- Après la suppression de son entrée, une photo gardée conserve sa date, qui redevient modifiable.

### Fenêtre d'une entrée
- Le formulaire d'une entrée a un champ « **Photos** », facultatif, après le commentaire, partout où il s'ouvre : « Ajouter », « Nouvelle entrée » d'un habitant, « Fait » sur une tâche récurrente ou une entrée prévue ([15](15-routine.md)), arrivée d'un habitant prévu ([18](18-planned-inhabitants.md)) et « Modifier ».
- Le champ n'existe ni dans « Relevé », ni dans « Prévoir », ni dans « Nouvel habitant » : on ajoute les photos ensuite, en modifiant l'entrée que l'habitant a créée. Un modèle de tâche ou une prévision n'a pas de photo.
- « Ajouter des photos » ouvre le choix de fichiers de l'appareil, plusieurs à la fois, autant de fois qu'on veut. Chaque photo choisie a une vignette et « Retirer ». Il n'y a ni légende ni recoupage dans cette fenêtre : la légende se met ensuite en plein écran.
- Une case « **Ajouter à la galerie** », décochée, apparaît dès qu'une photo est choisie. Elle vaut pour toutes les photos choisies, pas pour celles déjà jointes.
- Au-delà de 10 photos, celles déjà jointes comprises, les photos en trop ne sont pas retenues, et le champ le dit : « 10 photos au plus par entrée : 2 n'ont pas été ajoutées ». À 10, « Ajouter des photos » est désactivé.
- Un fichier trop lourd ou d'un autre format est signalé dès le choix, comme dans la 22, n'est jamais envoyé et n'empêche pas d'enregistrer l'entrée. Il compte dans les 10 jusqu'à son retrait.
- En modification, le champ montre aussi les photos **déjà jointes**, sans « Retirer » : elles se suppriment en plein écran.
- Changer de catégorie garde les photos choisies. Passer à « Relevé » ou « Prévoir » les abandonne, comme les autres champs propres à l'entrée ([13](13-log.md#fenêtre--ajouter-)).

### Envoi
- L'entrée est enregistrée **d'abord**, puis les photos partent **une par une**. Une entrée refusée n'envoie aucune photo. Refusée pour un champ, la fenêtre garde les photos choisies avec le reste de la saisie ; refusée par une notification (« bac archivé »), elle se ferme comme aujourd'hui et les photos sont abandonnées.
- Une fois l'entrée enregistrée, sa notification s'affiche, la page de retour est celle d'aujourd'hui ([13](13-log.md#créer-une-entrée)), et la fenêtre « **Envoi des photos** » prend la suite par-dessus cette page, avec la progression de chaque photo et de l'ensemble. Sans photo à envoyer, rien ne change.
- À la fin, si toutes sont parties, la fenêtre se ferme avec « 3 photos ajoutées », et la page se recharge à la même place.
- Une photo refusée n'arrête pas les suivantes. La fenêtre reste ouverte sur celles qui ont échoué, avec leur raison, « **Réessayer** » et « **Terminer** », qui les abandonne. « Réessayer » ne renvoie que les photos arrêtées par la connexion, la session ou une erreur du serveur, et n'est présent que s'il y en a : une photo refusée pour elle-même (format, taille, 11e de l'entrée) le serait encore. « Terminer », comme la fermeture pendant l'envoi, recharge la page dès qu'une photo est partie, avec « 4 photos ajoutées ». **L'entrée et les photos déjà envoyées restent** dans tous les cas ; une photo abandonnée peut être ajoutée plus tard en modifiant l'entrée.
- Les photos ne partent que si la page de retour reçoit l'identifiant de l'entrée, seule preuve qu'elle est enregistrée. Si elle ne reçoit ni identifiant ni notification d'erreur (cas rare : une autre requête a pris les données flash), la fenêtre s'ouvre quand même, avec « Terminer » seulement : « Les photos ne sont pas parties. Vérifiez que l'entrée est enregistrée, puis modifiez-la pour les ajouter. »
- Après une coupure, une photo reçue dont la réponse s'est perdue part une seconde fois, comme dans la 22, et le doublon compte dans les 10 : la dernière photo d'une entrée pleine peut être refusée. C'est accepté ; il suffit de supprimer le doublon et de la rajouter.
- Fermer la fenêtre pendant l'envoi, quitter l'application ou revenir en arrière suit les règles de la 22 ([fenêtre « Ajouter des photos »](22-gallery.md#fenêtre--ajouter-des-photos-)).

### Affichage sur une entrée
- Dans Activité ([20](20-activity.md)) et sur la page d'un habitant ([17](17-population.md#page-dun-habitant-vivariumsidpopulationinhabitantid)), une entrée qui a des photos montre une rangée de vignettes carrées, sous son commentaire : **4 au plus**. Au-delà, la quatrième porte « **+N** », le nombre de photos non montrées (« +6 » pour 10 photos). Une entrée sans photo ne change pas.
- Une photo mise dans la galerie reste aussi sur son entrée.
- Une vignette a pour nom accessible la légende ou, à défaut, « Photo 2 sur 10 » ; celle qui porte « +6 » ajoute « et 6 autres photos ».
- Les photos des entrées sont chargées en une requête pour toute la page, avec leurs auteurs en une autre, quel que soit le nombre d'entrées et de photos.

### Plein écran depuis une entrée
- Toucher une vignette ouvre la photo en plein écran par-dessus la page, avec les gestes et le clavier de la 22. « Précédente » et « Suivante » parcourent **les photos de cette entrée** seulement, y compris celles que cache « +N ».
- L'adresse prend `?photo=<id>` ; le retour du navigateur ou « Fermer » rend la page à la même place, le focus sur la vignette, ou sur celle qui porte « +N » si la photo n'a pas la sienne.
- `?photo=` d'une photo qui n'est sur aucune entrée affichée par la page est ignoré, sans notification. Il ne fait pas partie du contexte de retour des écritures sur l'entrée ([20](20-activity.md#ajouter)) ; seules les actions sur la photo le portent, voir plus bas.
- La photo montre sa date, sa légende et son auteur, comme dans la 22. Le menu `⋯`, absent sur un bac archivé :

| Action | Présente si | Effet |
|---|---|---|
| Modifier la légende | toujours | Fenêtre avec la légende seule. La photo reste ouverte. « Photo modifiée » |
| Ajouter à la galerie | photo masquée | La photo reste ouverte. « Photo ajoutée à la galerie » |
| Masquer | photo de la galerie ; le propriétaire seul pour la couverture | La photo reste ouverte, et sur son entrée. « Photo masquée ». Confirmée pour la couverture, comme dans la 22 |
| Supprimer | toujours ; le propriétaire seul pour la couverture | Confirmée ; ferme le plein écran. « Photo supprimée » |

- La couverture se choisit et se cadre depuis Photos, pas depuis une entrée.
- Ces actions reviennent sur la page d'où elles partent, avec son onglet, son filtre, sa date ou sa page, et avec `?photo=<id>`, sauf « Supprimer ».

### Plein écran depuis Photos
- Une photo jointe y a, sous sa légende, un lien vers son entrée : « Jointe à : Note, 12 décembre 2026 », avec la catégorie et le jour de l'entrée pour celui qui regarde.
- Le lien mène à Activité, onglet « Journal », à partir de ce jour (`?tab=log&date=2026-12-12#entry-<id>`), sur l'entrée elle-même : la page défile jusqu'à elle, lui donne le focus et la met en évidence un instant. Chaque entrée d'Activité porte cette ancre ; celle d'une entrée absente de la page est ignorée.
- « Modifier » n'y propose que la légende, avec la phrase « La date suit celle de l'entrée. » Pour une photo jointe masquée, « Remettre dans la galerie » se lit « Ajouter à la galerie », avec la notification du tableau ci-dessus. Les autres actions sont celles de la 22.

### Supprimer une entrée
- Supprimer une entrée **supprime ses photos masquées** et **garde celles de la galerie**, qui perdent leur lien. La couverture, toujours dans la galerie, reste donc couverture, même si c'est un membre qui supprime l'entrée.
- La confirmation le dit, après la catégorie et la date :

| Photos de l'entrée | Texte ajouté |
|---|---|
| Aucune | — |
| Toutes masquées | « Ses 3 photos seront supprimées. » |
| Les deux | « 2 photos seront supprimées, 1 restera dans la galerie. » |
| Toutes dans la galerie | « Ses 3 photos resteront dans la galerie. » |

- Les nombres sont ceux de la page affichée ; le serveur applique l'état des photos au moment de la suppression, sous verrou.
- Les photos partent dans la transaction de l'entrée, leurs fichiers après sa validation. Une suppression refusée (nombre d'un habitant qui deviendrait négatif, bac archivé) ne touche à aucune photo.

### Qui peut faire quoi ([11](11-sharing.md))
- Joindre des photos à une entrée, même d'un autre, est ouvert au propriétaire et aux membres, comme modifier l'entrée. Le reste suit la 22, couverture comprise.
- 404 pour un utilisateur qui n'est ni propriétaire ni membre.
- **Bac archivé** : photos consultables sur les entrées, aucune action ; toute écriture est refusée avec « bac archivé », y compris un envoi commencé avant l'archivage. L'entrée enregistrée avant reste, sans les photos qui n'étaient pas parties.

### Mise à jour en direct ([16](16-live-updates.md))
- Joindre, modifier, masquer ou supprimer une photo n'est **pas un changement** au sens de la 16 et n'émet pas d'event : aucune page qui suit le journal en direct n'affiche ses entrées. Créer, modifier ou supprimer l'entrée reste un changement, comme aujourd'hui.

### Assistants ([08](08-mcp.md))
Un assistant voit les photos que voit l'utilisateur, **masquées comprises**, avec le droit `read`. Il ne peut ni en ajouter, ni en modifier, ni en supprimer. Seul effet indirect : corriger la date d'une entrée avec `update_log_entry` change celle de ses photos, comme dans l'interface.

| Outil | Droit | Arguments | Résultat |
|---|---|---|---|
| `list_photos` | `read` | `vivariumId`, `inGallery` (facultatif : `true` la galerie, `false` les masquées, absent toutes), `from` et `to` (facultatifs, dates `YYYY-MM-DD` incluses), `page` (facultatif, défaut 1) | Les photos, dans l'ordre de la grille, 50 par page : identifiant, date, légende, nom de l'auteur, dans la galerie ou non, couverture ou non, et l'entrée de rattachement (identifiant et catégorie) ou `null` ; nombre de pages. Sans image |
| `get_photo` | `read` | `vivariumId`, `photoId` | Les mêmes informations pour une photo, et **l'image** |

- `list_log_entries`, `create_log_entry` et `update_log_entry` renvoient, pour chaque entrée, `photos` : identifiant, légende et `inGallery` de chacune, dans l'ordre, ou une liste vide. Sans image.
- `get_photo` renvoie **une photo par appel** : un contenu `image` du protocole, en JPEG, 1024 px au plus sur le côté le plus long, sans agrandir, la transparence sur fond blanc, et un contenu `text` avec les informations. L'image est produite à la demande depuis la photo stockée ; rien n'est gardé. C'est assez pour décrire une blessure ou des algues, et assez léger pour les assistants, dont la taille limite de réponse n'est pas documentée.
- Une photo inexistante ou d'un autre bac donne « photo introuvable » ; un fichier absent du disque, « Cette photo ne peut pas être lue », comme erreurs d'outil. Les dates de `list_photos` suivent les règles de `list_readings`, comparées à la date de la photo.
- Les limites de débit sont inchangées. Les logs d'un appel ne contiennent ni légende ni image.
- **Consentement** : la description du droit de lecture cite les photos, masquées comprises. La section « Applications connectées » du profil et les instructions du serveur les citent aussi.
- **Applications déjà connectées** : leur droit `read` couvre les photos dès la mise à jour, sans nouveau consentement, comme il a couvert la population et la routine. Les notes de version le disent, et rappellent qu'on peut révoquer un accès dans son profil.

### Erreurs
| Cas | Effet |
|---|---|
| Fichier trop lourd, d'un autre format ou illisible | Cette photo est refusée avec sa raison ; les suivantes partent |
| 11e photo d'une entrée (deux envois en même temps) | Refusée : « 10 photos au plus par entrée » ; les suivantes partent et sont refusées de même |
| Entrée supprimée pendant l'envoi | L'envoi s'arrête : « Cette entrée n'existe plus » ; les photos déjà envoyées ont suivi le sort de l'entrée |
| Connexion perdue, session expirée, bac archivé, accès retiré, erreur du serveur | L'envoi s'arrête, avec les règles et les messages de la [22](22-gallery.md#erreurs) |
| Le fichier d'une photo manque | Case neutre dans la rangée, « Cette photo ne peut pas être lue » en plein écran |

### Hors périmètre
- Joindre une photo déjà envoyée, détacher une photo, la déplacer vers une autre entrée.
- Choisir l'ordre des photos d'une entrée ; légende, recoupage ou galerie photo par photo avant l'envoi.
- Filtrer Activité ou Photos sur les photos jointes.
- **Habitant sur toute entrée**, **comparaison avant / après** et **photos d'un relevé** : features suivantes de la [feuille de route](../vision.md#vie-du-bac).
- Ajouter ou modifier une photo par un assistant ; plusieurs images par réponse, photo en pleine taille.

## Données
La table `photos` reçoit `log_entry_id`, nullable ([modèle de données](../data-model.md#photos)). Le même bac est garanti par une clé étrangère composée vers `log_entries` (`id`, `vivarium_id`).

- La migration ajoute l'unique sur `log_entries`, la colonne, sa clé et son index. Elle ne modifie aucune photo : les existantes n'ont pas d'entrée. Son `down` les retire ; les photos jointes restent alors dans leur bac, dans la galerie ou masquées.
- Supprimer l'entrée vide `log_entry_id` par la base ; le service supprime **avant** les photos masquées et retient leurs fichiers.
- **Verrous** : ajouter une photo jointe verrouille le bac en partage, puis l'entrée en écriture, avant de compter ses photos et de lire leur date. Modifier ou supprimer l'entrée garde l'ordre fixe de la [17](17-population.md#nombre-adr-0015) : le bac, la tâche ou la prévision, l'habitant, puis l'entrée, et ses photos en dernier. Mettre une photo dans la galerie, l'en retirer ou choisir la couverture verrouille déjà le bac en écriture : ces gestes ne croisent jamais la suppression de l'entrée.
- Supprimer un vivarium supprime ses photos jointes et leurs fichiers comme les autres ([22](22-gallery.md#données)).

## Routes et pages
Aucune route nouvelle.

- **`photos.store`** accepte `logEntryId` (UUID), et avec lui seulement `inGallery` (défaut : faux). Avec `logEntryId`, `takenOn` est refusé ; sans lui, rien ne change. Le nombre de photos et la date sont vérifiés et choisis par le service, sous verrou.

| Réponse ajoutée | Cas | Suite de l'envoi |
|---|---|---|
| 422 | L'entrée a déjà 10 photos ; `takenOn` avec `logEntryId`, ou `inGallery` sans lui | continue |
| 404 | L'entrée n'existe pas dans ce bac | s'arrête |

- **`photos.update`** : pour une photo jointe, `takenOn` est refusé et absent du formulaire. Pour une autre, il devient facultatif : absent, la date ne change pas, si bien que modifier la légende réussit même si l'entrée vient d'être supprimée. Le service en juge sous verrou. `caption` est toujours envoyée, vide pour l'effacer : un corps sans elle, comme un corps multipart non lu, est refusé sans rien changer.
- **`log_entries.store`** et **`log_entries.update`** redirigent comme aujourd'hui et donnent en plus l'identifiant de l'entrée enregistrée dans les données flash de la page. Les photos choisies et la fenêtre d'envoi vivent **hors de la page** qui a ouvert le formulaire (état partagé, fenêtre dans le layout) : la redirection peut changer de page, ou retirer la ligne d'où venait « Fait ».
- **Retours** : les actions sur une photo faites depuis Activité ou un habitant portent le même champ `from` et le même contexte que les actions sur l'entrée, plus `photo`, l'identifiant de la photo à garder ouverte, ajouté aux retours `activity` et `inhabitant` ([19](19-interface-redesign.md#routes-et-pages)).
- **Pages modifiées** : `activity/index`, `inhabitants/show`, `photos/index` et la fenêtre d'entrée. Les entrées reçoivent leurs photos par `LogEntryTransformer`, la photo ouverte dans `photos/index` son entrée (identifiant, catégorie, jour local).

Les données de démo reçoivent des entrées avec photos : une seule photo, plus de 4, et une dans la galerie.

## Critères d'acceptation

### Joindre
- **LPH-1** Le propriétaire et un membre joignent une photo à une entrée de chaque catégorie, y compris créée par un autre : elle a l'entrée, son auteur, n'est pas dans la galerie et apparaît dans l'onglet « Masquées ». Avec `inGallery`, elle est dans la galerie et pas dans « Masquées ».
- **LPH-2** La 11e photo d'une entrée est refusée en 422 avec son message, sans fichier sur le disque ; deux envois simultanés sur une entrée de 9 photos en laissent 10.
- **LPH-3** Une photo envoyée pour une entrée d'un autre bac du même propriétaire, supprimée ou inconnue répond 404 en JSON et ne laisse ni photo ni fichier. La base refuse une photo liée à une entrée d'un autre bac.
- **LPH-4** `takenOn` avec `logEntryId`, et `inGallery` sans `logEntryId`, sont refusés en 422. Sans `logEntryId`, un ajout reste dans la galerie, sans entrée.
- **LPH-5** Créer une entrée, depuis « Ajouter » comme par « Fait » sur une tâche ou une prévision, ou la modifier, donne son identifiant dans les données flash de la page de retour, qui ne change pas. Une entrée refusée, pour un champ ou parce que le bac est archivé, n'en donne pas ; dans le second cas, la page a la notification d'erreur.

### Date
- **LPH-6** La photo a le jour de l'entrée dans le fuseau de celui qui l'envoie (entrée à 23 h 30 UTC, utilisateur en `Europe/Paris` : le lendemain). Une photo ajoutée ensuite par un membre d'un autre fuseau a la même date que les premières, même si ce jour est encore demain pour lui.
- **LPH-7** Changer l'instant d'une entrée donne le nouveau jour à toutes ses photos et change leur place dans la grille. La modifier sans changer son instant garde leur date, même depuis un autre fuseau. Changer sa catégorie garde ses photos.
- **LPH-8** Modifier la légende d'une photo jointe réussit ; envoyer une date est refusé, sans rien changer. Une fois l'entrée supprimée, la photo gardée a la même date et accepte d'en changer ; sa légende se modifie aussi sans envoyer de date, qui reste la même.

### Affichage
- **LPH-9** Activité (« Tout » et « Journal ») et la page d'un habitant, rendues par le serveur, donnent les photos de chaque entrée dans l'ordre d'envoi, et montrent 4 vignettes et « +6 » pour 10 photos, 4 sans « +N » pour 4.
- **LPH-10** Le nombre de requêtes d'Activité et de la page d'un habitant est le même avec une entrée illustrée et avec vingt.
- **LPH-11** Dans Photos, une photo jointe ouverte donne la catégorie et le jour de son entrée dans le fuseau de celui qui regarde, avec le lien vers Activité à cette date et l'ancre de l'entrée ; la page visée contient l'entrée et cette ancre. Une photo sans entrée n'a pas de lien.
- **LPH-12** L'auteur d'une photo jointe suit la règle GAL-10 sur une entrée.

### Galerie, couverture, suppression
- **LPH-13** Mettre une photo jointe dans la galerie, puis la masquer, garde son lien et son entrée la montre toujours. Depuis Activité ou un habitant, l'action, comme la modification de la légende, revient à la page d'origine, avec son onglet, son filtre, sa date ou sa page, et la photo ouverte ; la suppression y revient sans photo ouverte.
- **LPH-14** Supprimer une photo jointe garde l'entrée et ses autres photos.
- **LPH-15** Supprimer une entrée qui a deux photos masquées et une dans la galerie supprime les deux premières et leurs fichiers, et garde la troisième, sans entrée. La confirmation donne les deux nombres, au singulier et au pluriel, en `fr` et en `en`.
- **LPH-16** Un membre qui supprime une entrée dont une photo est la couverture : l'entrée disparaît, la couverture reste, avec son cadrage. Masquer ou supprimer cette photo lui est refusé avec « Réservé au propriétaire du bac ».
- **LPH-17** Une suppression d'entrée refusée (nombre d'un habitant, bac archivé) garde l'entrée, ses photos et leurs fichiers.
- **LPH-18** Une photo mise dans la galerie pendant la suppression de son entrée est soit gardée dans la galerie, soit supprimée avec une réponse 404 : jamais une ligne sans fichier, ni l'inverse.

### Accès et données
- **LPH-19** Un utilisateur qui n'est ni propriétaire ni membre reçoit 404 en joignant une photo. Sur un bac archivé, ou archivé entre l'entrée et l'envoi, joindre est refusé avec « bac archivé » en JSON, et les entrées montrent toujours leurs photos.
- **LPH-20** La migration garde les photos existantes, sans entrée, avec leur couverture et leur cadrage. Son `down` garde les photos jointes dans leur bac et leur état.
- **LPH-21** Joindre, modifier, masquer ou supprimer une photo n'émet aucun event métier ; créer l'entrée n'en émet qu'un.

### Assistants et langues
- **LPH-22** `list_photos` renvoie les photos de la galerie et masquées, avec leur entrée ; `inGallery`, `from`, `to` et `page` les limitent ; une date mal formée est refusée dans la langue de l'utilisateur.
- **LPH-23** `get_photo` renvoie un JPEG de 1024 px au plus et ses informations, y compris pour une photo masquée ou d'un bac archivé ; une photo de 300 × 200 garde sa taille. Une photo d'un autre bac ou inconnue donne « photo introuvable » ; un fichier absent, son message.
- **LPH-24** `list_log_entries`, `create_log_entry` et `update_log_entry` renvoient les photos de chaque entrée, sans image, et `list_log_entries` sans requête par entrée.
- **LPH-25** `list_photos` et `get_photo` sont disponibles avec le seul droit `read`, y compris pour une application connectée avant cette feature ; ils donnent « bac introuvable » pour un bac que l'utilisateur ne voit pas. Aucun outil n'ajoute, ne modifie ni ne supprime une photo ; `update_log_entry` avec une nouvelle date ne change que la date des photos de l'entrée. Leurs logs n'ont ni légende ni image.
- **LPH-26** L'écran de consentement, la section « Applications connectées » et les instructions du serveur MCP citent les photos, les deux premiers en `fr` et en `en`.

À vérifier **à la main**, dans un navigateur et sur un téléphone, les tests fonctionnels ne le pouvant pas :
- joindre des photos prises à l'instant, sur Android et iPhone, depuis « Ajouter », « Fait », un habitant et « Modifier » ;
- la fenêtre d'envoi : progression, une photo refusée au milieu, réseau coupé puis « Réessayer », « Terminer » après un envoi partiel, fermeture pendant l'envoi, page de retour sans l'identifiant de l'entrée, bac archivé avant l'enregistrement, et la ligne « Fait » qui disparaît de « À faire » pendant ce temps ;
- choisir 12 photos ; choisir un fichier refusé et enregistrer quand même ; une entrée refusée qui garde les photos choisies ;
- le plein écran depuis une entrée : gestes, limites aux photos de l'entrée, photos cachées par « +N », retour du téléphone, place et focus à la fermeture ;
- le lien d'une photo vers son entrée : défilement, focus, mise en évidence ;
- la rangée de vignettes à 390, 1024 et 1440 px, dans les deux thèmes, et la case neutre d'un fichier absent ;
- `get_photo` depuis Claude et ChatGPT, web et téléphone : l'image est bien vue par le modèle, y compris une photo très détaillée, et non affichée comme du texte.
