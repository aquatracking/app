# Interface

Règles de mise en page des pages Inertia. Elles s'appliquent à toute nouvelle page ; une page qui n'entre dans aucun gabarit demande d'abord de modifier ce document. Le choix de la navigation est expliqué dans les ADR [0009](adr/0009-navigation-sidebar.md) et [0017](adr/0017-barre-du-bas-et-sections-regroupees.md).

> Ce document décrit l'interface issue de la [refonte](features/19-interface-redesign.md), dont toutes les étapes sont livrées.

## Principes

- **On reconnaît un bac, pas un tableau de chiffres.** Le vivarium est vu de face : sa cuve, posée sur son meuble. C'est la seule fantaisie de l'interface ; le reste est sobre.
- **L'état normal est neutre.** Seul un problème est en couleur.
- **Le téléphone d'abord** pour saisir et cocher, le grand écran pour lire.

## Ossature

Les pages d'un utilisateur connecté utilisent le layout `app`. Un vivarium a six **sections** : Tableau de bord, À faire, Activité, Population, Photos, Réglages. Une page de détail sans entrée propre garde active celle d'où elle dépend : Population pour un habitant, Tableau de bord pour un graphe. Une page de configuration devient un onglet des Réglages ; une page consultée régulièrement (matériel) s'insère entre Population et Photos.

### Desktop (à partir de 768 px)
**Barre latérale** (`Sidebar`, 256 px), repliable en icônes (bouton en bas de la barre, ou Ctrl/⌘+B), sans barre supérieure :
- **sélecteur de bac** : mini-cuve et nom du vivarium ouvert, ou « Choisir un bac » ;
- **groupe global** : Accueil, Agenda, avec le total dû hors d'un vivarium ;
- **sections du contexte** : dans un vivarium, ses six sections, « À faire » avec le nombre dû ; dans l'administration, Utilisateurs et Invitations ; ailleurs, aucune ;
- en bas : Administration (administrateurs) et le menu de l'utilisateur (nom, profil, déconnexion).

### Mobile
- **Dans un vivarium** : en haut, une barre avec ⌂ (accueil) et le sélecteur de bac ; en bas, une barre d'onglets Bac, À faire, Ajouter, Activité, Plus. « Plus » ouvre une feuille : Population, Photos et Réglages, puis Agenda, Administration (administrateurs) et le compte.
- **Hors d'un vivarium** : pas de barre du bas. L'accueil a son titre et son menu `⋯` (agenda, archivés, administration, compte) ; les autres pages, une barre avec ⌂ et leur titre. Les pages de l'administration ont des onglets Utilisateurs et Invitations.
- La barre du bas respecte la zone de sécurité de l'appareil et s'efface quand le clavier est ouvert.

### Sélecteur de bac
Il liste les vivariums en service (mini-cuve, nom, type · profil · volume), le courant coché, puis « Archivés » et « Nouveau bac ». Un vivarium archivé ouvert y apparaît avec un badge. Choisir un bac garde la [section ouverte](features/19-interface-redesign.md#navigation-04-adr-0017).

### Autres pages
Les pages isolées (connexion, inscription, mot de passe oublié, réinitialisation, installation, autorisation OAuth) utilisent le layout `isolated`, sans navigation. Les pages d'erreur utilisent le layout `app` pour un utilisateur connecté, pour qu'il retrouve ses bacs, et sont isolées sinon. Les notifications flash sont des toasts (`Sonner`), au-dessus de la barre du bas.

## Gabarits de page

1. **Page de données** (tableau de bord, à faire, agenda, activité, population, habitant, photos, graphe, accueil, archivés, listes de l'administration) : une colonne principale et, si besoin, une colonne de droite qui passe au-dessus ou au-dessous sur mobile, selon la spec.
2. **Page de réglages** (onglets des Réglages, profil, création d'un vivarium) : une suite de **sections** séparées par un filet, chacune en deux colonnes sur desktop (titre et description 1/3, contenu 2/3), en une sur mobile. Le contenu d'une section est dans un tiroir ; une liste est elle-même le tiroir. Une section a son propre bouton d'enregistrement, principal ; ses autres actions (« Nouveau capteur », « Partager ») sont sous le tiroir, neutres, de largeur naturelle et alignées à gauche. Les actions qui retirent quelque chose (archiver, quitter) sont dans une dernière section, au titre ordinaire.
3. **Page isolée** : une carte étroite centrée. C'est le seul gabarit en colonne étroite.

Chaque page commence par un **en-tête** (`PageHeader`) : titre, description facultative et actions. Le fil d'Ariane, ou le lien de retour sur mobile, est au-dessus du titre, sur les seules pages de détail (graphe, habitant). Sur le tableau de bord mobile, le sélecteur de bac tient lieu de titre visible : le `h1` reste celui de l'en-tête, gardé pour les lecteurs d'écran (`sr-only`), et le sélecteur n'est pas un titre dans le HTML. De même, sur un graphe, la liste déroulante des paramètres tient lieu de titre visible (emplacement `title` de `PageHeader`). Toute page a un et un seul `h1`, y compris dans le HTML du serveur.

Le HTML du serveur contient les deux ossatures, mobile et desktop, et le CSS choisit : rien ne saute au chargement. `useIsMobile` ne sert qu'aux fenêtres, qui s'ouvrent dans le navigateur.

### Alignements
- **Mêmes bords gauche et droit** pour tout le contenu et sur toutes les pages : la largeur maximale est celle du layout, jamais celle d'une page. Un plateau a la largeur de son meuble, filets compris ; la cuve posée dessus aussi, ou elle est plus étroite et centrée si sa forme la rendrait trop haute ([21](features/21-tank-shape-and-framing.md#taille-de-la-cuve)).
- L'**action principale** est la dernière à droite de l'en-tête, à la même hauteur sur toutes les pages, le menu `⋯` juste avant.
- **Contrôles de 44 px** de haut, contour compris. Le `⋯` n'a pas de fond : sa cible fait 44 px, ses points s'alignent sur la marge intérieure.
- Dans une liste, les **colonnes de droite** (bac, date, retard, nombre, actions) ont une largeur fixe et gardent leur place quand elles sont vides. Un nom trop long est coupé par « … », jamais la valeur.
- Les blocs d'une même rangée ont la même hauteur, leur dernière ligne calée en bas.
- Le meuble a 3 colonnes à partir de 1360 px, 2 à partir de 1024 px ; sur mobile, les tuiles sont des lignes.

## Actions

- **Navigation** : passer d'une page à une autre se fait par la navigation, jamais par un bouton dans la page. Une page peut avoir des **onglets** quand ce sont des vues de ses propres données, avec l'onglet dans l'URL (`?tab=`) : Agenda, Routine et Prévu de la page « À faire », Tout, Relevés, Journal et Capteurs d'Activité, Galerie et Masquées de Photos. Les onglets des Réglages sont des liens entre des pages distinctes, de même apparence, comme les plages d'un graphe (`?range=`). Un lien lié au contexte reste permis : action d'un état vide, entrée d'un menu `⋯`, « Tout voir » d'un bloc.
- **En-tête** : au plus **une** action principale visible. Les autres actions de la page sont dans un menu `⋯`. Les pages des Réglages n'en ont pas : leurs actions sont dans leur section.
- **Ajouter** (relevé, entrée du journal, prévision) : action principale de toutes les pages d'un vivarium qui montrent ce qu'elle crée. Desktop : bouton de l'en-tête et `Dialog` ; mobile : barre du bas et `Drawer`. La fenêtre propose Relevé, Entrée du journal ou Prévoir ([19](features/19-interface-redesign.md#fenêtre--ajouter--13-15)). `?add=reading` ouvre le tableau de bord avec cette fenêtre.
- **Action propre à une page** (« Nouvel habitant », « Nouvelle entrée » d'un habitant, « Ajouter des photos ») : bouton de l'en-tête sur desktop, bouton flottant sur mobile, au-dessus de la barre du bas s'il y en a une.
- **Photo en plein écran** : couvre toute la page, sur mobile comme sur desktop, avec son adresse (`?photo=`) ; le retour du navigateur la ferme. Ses actions sont dans un menu `⋯` ([22](features/22-gallery.md#plein-écran)). Ouverte depuis une entrée du journal, elle parcourt les photos de cette entrée, par-dessus la page ([23](features/23-log-photos.md#plein-écran-depuis-une-entrée)).
- **Fenêtre** : titre, contenu qui défile, pied fixe « Annuler » et action.
- **Lignes d'une liste ou d'un tableau** : un menu `⋯` par ligne plutôt qu'une suite de boutons. Une seule action peut rester visible si la ligne n'en a pas d'autre, ou si c'est celle pour laquelle la liste existe : le rond « Fait » ou le « + » d'une ligne « À faire ». Une ligne qui n'a qu'une destination est un lien tout entière.
- **Actions destructives** (supprimer, retirer, quitter, révoquer) : dans un menu, une dernière section ou seules sur leur ligne, confirmées par un `AlertDialog`. Exceptions écrites dans les specs : la suppression d'un compte se confirme en saisissant son email ([03](features/03-admin.md)), et ne plus suivre un paramètre sans plage ni durée modifiée est immédiat car rien n'est perdu ([10](features/10-target-ranges.md), [14](features/14-measure-schedule.md)).
- **Actions réservées au propriétaire** : masquées pour un membre. La policy reste la garde ([11](features/11-sharing.md)).
- **Vivarium archivé** : un bandeau en haut de chaque page du vivarium, avec « Désarchiver » pour le propriétaire. Les actions d'écriture sont masquées, « Ajouter » compris ([04](features/04-vivariums.md)).
- **Mise à jour en direct** : sans indicateur ni mise en valeur ; une fenêtre ouverte reste ouverte et garde sa saisie ([16](features/16-live-updates.md)).

## Identité visuelle

- **Cuve** : la photo de couverture du bac ou, sans elle, le dessin de son type, sous sa lampe et posée sur un **plateau** sombre. Elle a la forme du bac, longueur ÷ hauteur, et la photo y suit son cadrage ([21](features/21-tank-shape-and-framing.md)). Le plateau n'existe que sous une cuve : grand sur le tableau de bord, petit sur l'accueil. Celle du tableau de bord mène à Photos. Un vivarium n'est jamais représenté par des initiales.
- **Scènes** : les quatre dessins (aquarium, eau de mer, terrarium, paludarium) sont des SVG statiques dans `inertia/assets/scenes/`, publiés par Vite sous `/assets/` et mis en cache par le navigateur, jamais écrits dans le HTML. Chacun contient ses deux thèmes (`prefers-color-scheme`) : ses couleurs sont les seules hors des jetons. L'essentiel du dessin est en bas et au centre, car la cuve, dont la forme varie, garde le bas et le centre du dessin.
- **Mini-cuve** : le vivarium en petit, dans le sélecteur et partout où une liste mêle plusieurs bacs, où elle prend la place de l'icône de catégorie. Sa forme est la même pour tous les bacs ; elle montre le centre du cadrage.
- **Tiroir** : le bloc de contenu, blanc, droit en haut et arrondi en bas, ses lignes séparées par des filets. Pas de carte dans une carte.
- **Accent unique** (`--primary`, bleu-vert) dans les deux thèmes, pour les actions, la sélection et les courbes.
- **Couleurs d'état** réservées aux plages cibles ([10](features/10-target-ranges.md)) : orange à surveiller, rouge hors limites. « Dans la cible » est **gris**, avec sa coche. Un état a toujours une icône et un libellé, jamais la couleur seule. Un retard, une mesure périmée ou à mesurer sont **neutres** : une étiquette grise, pleine et sombre au-delà de 7 jours de retard. Le rouge sert aussi aux actions destructives.
- **Couleur du type de vivarium** (aquarium bleu ciel, terrarium ambre, paludarium émeraude) réservée au dessin de la cuve.
- **Police** : Figtree, servie par l'instance, avec la police du système en repli. Corps 400, libellés 500, titres et valeurs 600 à 700. Chiffres à chasse fixe dans les colonnes.
- **Contraste** : au moins 4,5:1 pour tout texte, dans les deux thèmes. Le thème suit le réglage du système (`prefers-color-scheme`).
- Couleurs, rayons et ombres viennent des jetons de `inertia/css/app.css`, jamais d'une valeur écrite dans un composant.

## Composants

Composants de shadcn-vue (`inertia/components/ui/`, ajoutés avec `pnpm shadcn-vue add`), **personnalisés dans le dépôt** : ce sont eux le design system. À préférer à un équivalent écrit à la main. `/dev/styleguide` les montre, en développement seulement.

| Besoin | Composant |
|---|---|
| Navigation desktop, menu utilisateur | `Sidebar`, `DropdownMenu` |
| Onglets-liens entre des pages (Réglages, administration sur mobile) ou les vues d'une page (plages d'un graphe) | `LinkTabs`, avec un libellé court facultatif ; la rangée défile faute de place |
| Bouton | `Button`, quatre variantes : principale, neutre, discrète, destructive |
| Onglets, choix exclusif court | `Tabs`, en segments |
| Fil d'Ariane | `Breadcrumb` |
| Actions secondaires | `DropdownMenu` |
| Confirmation d'une action destructive | `AlertDialog` |
| Formulaire court sur desktop / mobile | `ResponsiveDialog` (`Dialog` / `Drawer`) ; ses boutons dans un `DialogFooter` à la fin du formulaire, qui reste visible pendant que les champs défilent |
| Bloc de contenu | `Card`, dessinée en tiroir |
| Liste sans contenu | `Empty` |
| Info-bulle d'une icône seule | `Tooltip` |
| Section de formulaire | `Field`, `FieldSet`, `Separator` |
| Texte à copier (jeton, bloc YAML) | `CopyField` : sur une ligne, ou en bloc gris qui défile avec son bouton dans le coin |
| Quantité et son unité | `UnitInput`, unité à droite dans le champ et non dans le libellé |
| Étiquette | `Badge` : neutre, en contour, pleine et sombre, destructive |
| Menu `⋯` d'une page ou d'une ligne | `MoreButton`, qui aligne ses points sur la marge intérieure |
| Action flottante sur mobile | `FloatingButton`, bouton ordinaire sur desktop |
| Champ libre avec suggestions de valeurs déjà saisies | `SuggestionInput` (`Autocomplete` de reka-ui et liste du `Combobox`), jamais un `datalist` : sa liste, dessinée par le navigateur, se place mal sur mobile. Entrée envoie le texte saisi, et ne choisit une suggestion qu'après un déplacement dans la liste avec les flèches |

Composants propres à l'application, un seul de chaque :

| Besoin | Rôle |
|---|---|
| Cuve (`VivariumTank`) | Le bac vu de face, grand (`large`, tableau de bord) ou petit (`small`, accueil et archivés). Suivie d'un bloc `cabinet`, dont le bord du haut est le plateau |
| Mini-cuve (`VivariumMini`) | Le bac en petit, dans une liste ou un sélecteur |
| Schéma des dimensions (`DimensionsSketch`) | Le bac en perspective au-dessus de ses champs de dimensions, dans le formulaire d'un bac : dit quel côté est lequel |
| Carte de bac (`VivariumCard`) | Petite cuve et meuble à partir de 1024 px, ligne compacte en dessous |
| Meuble (utilitaire `cabinet`) et tuile (`MeasureTile`) | Paramètres suivis du tableau de bord. Chaque tuile porte son filet de droite et du bas : la dernière rangée reste propre quel que soit leur nombre |
| Mini-courbe (`Sparkline`) | Courbe d'une tuile, avec la bande de sa plage cible |
| État de mesure (`MeasureState`) | Icône, libellé et couleur d'un état ou d'un niveau : **seul** composant qui connaît les couleurs d'état, avec les limites d'alerte tracées sur un graphe |
| Rangée d'agenda (`AgendaRow`) | Une ligne de tâche, de prévision, de projection ou de mesure due, partagée par À faire, l'agenda global, le tableau de bord et « Prévu » de la population ; groupée par date dans une feuille (`AgendaSheet`) sur les deux premiers, avec sa date dans la ligne sur la dernière |
| Vignette de photo (`PhotoThumbnail`) | Photo carrée de la grille, d'une entrée du journal et des fenêtres où l'on choisit des photos, case neutre si son fichier ne se charge pas |
| Photos d'une entrée (`EntryPhotos`) | Rangée de 4 vignettes au plus sous le commentaire d'une entrée, dans Activité et sur la page d'un habitant ; la dernière porte « +N ». Ouvre `PhotoViewer` par-dessus la page |
| Progression d'un envoi de photos (`BatchProgress`) et sa confirmation d'arrêt (`StopSendingDialog`) | Partagées par « Ajouter des photos » et « Envoi des photos » |
| Barre du bas (`BottomBar`), sélecteur de bac (`VivariumSwitcher`) | Navigation |
| Courbe en escalier (`StepCurve`), et la petite (`StepSparkline`) | Nombre d'un habitant entre ses entrées, sur un axe temporel réel et depuis 0, en pointillés s'il n'est pas compté. Une différence qui en toucherait une autre n'est pas écrite |

**Focus** : une fenêtre rend le focus à ce qui l'a ouverte. Si c'était une rangée d'agenda qui a disparu, il va à la rangée qui prend sa place, sinon au titre (`use_return_focus`, partagé par les fenêtres et les confirmations de ces rangées).
