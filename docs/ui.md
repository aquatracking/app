# Interface

Règles de mise en page des pages Inertia. Elles s'appliquent à toute nouvelle page ; une page qui n'entre dans aucun gabarit demande d'abord de modifier ce document. Le choix de la navigation est expliqué dans l'[ADR 0009](adr/0009-navigation-sidebar.md).

## Ossature

Les pages d'un utilisateur connecté utilisent le layout `app` :

- **Barre latérale** (`Sidebar`), repliable en icônes sur desktop (raccourci Ctrl/⌘+B), ouverte dans un `Sheet` depuis la barre supérieure sur mobile.
  - **Sélecteur de bac** en haut. Il montre le vivarium ouvert, ou « Choisir un bac » hors d'un vivarium. Son menu liste les vivariums en service (photo ou illustration, nom), puis « Archivés » et « Nouveau bac ». Un vivarium archivé ouvert y apparaît avec un badge.
  - **Groupe global** sous le sélecteur, toujours affiché : Accueil, Agenda ([15](features/15-routine.md#agenda-global-agenda)). L'entrée de la page ouverte est active.
  - **Sections du contexte** ensuite :
    - dans un vivarium, sous un intertitre au nom du bac : Tableau de bord, À faire, Historique, Journal, Population, Paramètres suivis, Capteurs, Partage, Réglages. Paramètres suivis et Réglages sont réservés au propriétaire et masqués sur un vivarium archivé ; À faire, Capteurs, Journal et Population sont visibles des membres et sur un vivarium archivé ([12](features/12-sensors.md), [13](features/13-log.md), [15](features/15-routine.md), [17](features/17-population.md)). Une page de détail sans entrée propre (la page d'un habitant) garde active l'entrée de sa liste. Les futures pages d'un vivarium (matériel) s'insèrent entre Population et Paramètres suivis ;
    - dans l'administration : Utilisateurs, Invitations ;
    - ailleurs (accueil, agenda, archivés, création, profil) : aucune section.
  - En bas : Administration (administrateurs seulement) et le menu de l'utilisateur (nom, profil, déconnexion).
- **Barre supérieure** dans le contenu : bouton d'ouverture de la barre latérale et fil d'Ariane (`Breadcrumb`). Sur un graphe, `Bac › pH` ; sur un habitant, `Bac › Population › Rex`.
- Les notifications flash restent des toasts (`Sonner`).

Les pages isolées (connexion, inscription, mot de passe oublié, réinitialisation, installation, autorisation OAuth) utilisent le layout `isolated`, sans barre latérale. Les pages d'erreur utilisent le layout `app` : avec la barre latérale pour un utilisateur connecté, pour qu'il retrouve ses bacs, isolées sinon.

## Gabarits de page

1. **Page de données** (tableau de bord, à faire, agenda, historique, journal, population, habitant, graphe, accueil, archivés, partage, listes de l'administration) : toute la largeur utile (`max-w-6xl`). Les cartes et tuiles sont en grille dont le nombre de colonnes suit la largeur. L'accueil commence par la liste « À faire » quand elle n'est pas vide ([14](features/14-measure-schedule.md)). Une page de données peut finir par une zone sensible (partage : « Quitter ce bac » pour un membre).
2. **Page de réglages** (profil, réglages d'un vivarium, paramètres suivis, création d'un vivarium) : une suite de **sections** séparées par un `Separator`, pas une pile de `Card`. Sur desktop, chaque section a deux colonnes : titre et description à gauche (1/3), contenu à droite (2/3) ; sur mobile, une seule. Une section a son propre bouton d'enregistrement. Les actions irréversibles ou qui retirent quelque chose (archiver, quitter) sont dans une dernière section « Zone sensible ».
3. **Page isolée** : une carte étroite centrée. C'est le seul gabarit en colonne étroite.

Chaque page commence par un **en-tête** (`PageHeader`) : titre, description facultative et actions. Les sections d'une page de réglages sont des `SettingsSection` (`danger` pour la zone sensible).

## Actions

- **Navigation** : passer d'une page d'un vivarium à une autre se fait par la barre latérale, jamais par un bouton dans la page. Une page peut avoir des **onglets** (`Tabs`) quand ce sont des vues de ses propres données, avec l'onglet dans l'URL (`?tab=`) : Agenda, Routine et Prévu de la page « À faire » ([15](features/15-routine.md)). Un lien lié au contexte reste permis : action d'un état vide (« Ajouter des paramètres »), entrée d'un menu `⋯` (« Voir le graphe », « Plages et rythme »).
- **En-tête** : au plus **une** action principale visible (« Ajouter », « Partager », « Inviter »). Les autres actions de la page sont dans un menu `⋯` (`DropdownMenu`).
- **Lignes d'une liste ou d'un tableau** : un menu `⋯` par ligne plutôt qu'une suite de boutons. Une seule action peut rester un bouton si la ligne n'en a pas d'autre, ou si c'est l'action pour laquelle la liste existe, à côté du menu (« Fait » d'une ligne de la page « À faire », [15](features/15-routine.md)). Une ligne qui n'a qu'une destination peut être un lien tout entière, avec un libellé qui l'annonce (« Relevé » ou « Voir » d'une ligne « À faire » de l'accueil, [14](features/14-measure-schedule.md#accueil-04), [15](features/15-routine.md) ; un habitant de la page Population, [17](features/17-population.md)).
- **Actions destructives** (supprimer, retirer, quitter, révoquer) : dans un menu, une zone sensible ou seules sur leur ligne, confirmées par un `AlertDialog`. Exceptions écrites dans les specs : la suppression d'un compte se confirme en saisissant son email ([03](features/03-admin.md)), et ne plus suivre un paramètre sans plage ni durée modifiée est immédiat car rien n'est perdu ([10](features/10-target-ranges.md), [14](features/14-measure-schedule.md)).
- **Actions réservées au propriétaire** : masquées pour un membre. La policy reste la garde ([11](features/11-sharing.md)).
- **Vivarium archivé** : un bandeau en haut de chaque page du vivarium, avec « Désarchiver » pour le propriétaire. Les actions d'écriture sont masquées ([04](features/04-vivariums.md)).
- **Ajouter** (relevé ou entrée du journal) : action principale du tableau de bord et des graphes. Sur mobile, bouton flottant en bas de l'écran et formulaire dans un `Drawer` ; sur desktop, bouton principal de l'en-tête et `Dialog`. La fenêtre propose « Relevé » puis les catégories du journal, et s'ouvre sur « Relevé ». Une ligne « À faire » de l'accueil qui n'a que des paramètres ouvre le tableau de bord avec cette fenêtre déjà ouverte (`?add=reading`, [14](features/14-measure-schedule.md#accueil-04)) ; une ligne qui a une tâche ou une prévision mène à la page « À faire » du bac ([15](features/15-routine.md)). Sur la page Journal, l'action principale est « Nouvelle entrée » : même présentation et même fenêtre, sans « Relevé » ([06](features/06-measures.md), [13](features/13-log.md)).
- **Mise à jour en direct** : le tableau de bord, les graphes, l'accueil, la page « À faire » et l'agenda se mettent à jour sans indicateur ni mise en valeur ; une fenêtre ouverte reste ouverte et garde sa saisie ([16](features/16-live-updates.md)).
- **Prévoir** (tâche récurrente ou entrée prévue) : action principale de la page « À faire » et de l'agenda global, avec la même présentation qu'« Ajouter » ; la fenêtre choisit « Une fois » ou « Régulièrement ». Une ligne de tâche ou de prévision y garde le bouton « Fait », qui ouvre la fenêtre d'entrée du journal préremplie ([15](features/15-routine.md)).

## Identité visuelle

- **Accent unique** (`--primary`, indigo) pour toute l'application, dans les deux thèmes. Les couleurs des graphes (`--chart-*`) s'accordent avec lui.
- **Couleurs d'état** réservées aux plages cibles ([10](features/10-target-ranges.md)) : vert dans la plage, orange à surveiller, rouge hors limites. Rien d'autre ne les emploie : la marque d'un paramètre à mesurer ou périmé ([14](features/14-measure-schedule.md)) est un badge neutre, en contour ou plein, avec son icône et son libellé, sans ces couleurs ni l'accent.
- **Couleur du type de vivarium** (aquarium bleu ciel, terrarium ambre, paludarium émeraude) réservée à ce qui représente le vivarium : illustration par défaut, avatar du sélecteur. Elle ne colore ni les boutons ni les états.
- Le thème clair ou sombre suit le réglage du système (`prefers-color-scheme`).
- Un vivarium est représenté par sa photo ou, sans photo, par l'illustration de son type (`VivariumPicture`), jamais par des initiales.

## Composants

Composants de shadcn-vue (`inertia/components/ui/`, ajoutés avec `pnpm shadcn-vue add`) à préférer à un équivalent écrit à la main :

| Besoin | Composant |
|---|---|
| Navigation, sélecteur de bac, menu utilisateur | `Sidebar`, `DropdownMenu` (bac représenté par `VivariumPicture`) |
| Fil d'Ariane | `Breadcrumb` |
| Actions secondaires | `DropdownMenu` |
| Confirmation d'une action destructive | `AlertDialog` |
| Formulaire court sur desktop / mobile | `ResponsiveDialog` (`Dialog` / `Drawer`) |
| Liste sans contenu | `Empty` |
| Info-bulle d'une icône seule | `Tooltip` |
| Section de formulaire | `Field`, `FieldSet`, `Separator` |
| Champ libre avec suggestions de valeurs déjà saisies | `SuggestionInput` (`Autocomplete` de reka-ui et liste du `Combobox`), jamais un `datalist` : sa liste, dessinée par le navigateur, se place mal sur mobile. Entrée envoie le texte saisi, et ne choisit une suggestion qu'après un déplacement dans la liste avec les flèches |
