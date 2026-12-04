# Interface

Règles de mise en page des pages Inertia. Elles s'appliquent à toute nouvelle page ; une page qui n'entre dans aucun gabarit demande d'abord de modifier ce document. Le choix de la navigation est expliqué dans l'[ADR 0009](adr/0009-navigation-sidebar.md).

## Ossature

Les pages d'un utilisateur connecté utilisent le layout `app` :

- **Barre latérale** (`Sidebar`), repliable en icônes sur desktop (raccourci Ctrl/⌘+B), ouverte dans un `Sheet` depuis la barre supérieure sur mobile.
  - **Sélecteur de bac** en haut. Il montre le vivarium ouvert, ou « Tous les bacs » hors d'un vivarium. Son menu liste les vivariums en service (photo ou illustration, nom), puis « Tous les bacs » et « Archivés ». Un vivarium archivé ouvert y apparaît avec un badge.
  - **Sections du contexte** au milieu :
    - dans un vivarium : Tableau de bord, Historique, Paramètres suivis, Partage, Réglages. Paramètres suivis et Réglages sont réservés au propriétaire et masqués sur un vivarium archivé. Les futures pages d'un vivarium (journal, population, matériel, routine) s'insèrent entre Historique et Paramètres suivis ;
    - dans l'administration : Utilisateurs, Invitations ;
    - ailleurs (accueil, archivés, création, profil) : aucune section.
  - En bas : Administration (administrateurs seulement) et le menu de l'utilisateur (nom, profil, déconnexion).
- **Barre supérieure** dans le contenu : bouton d'ouverture de la barre latérale et fil d'Ariane (`Breadcrumb`). Sur un graphe, `Bac › pH`.
- Les notifications flash restent des toasts (`Sonner`).

Les pages isolées (connexion, inscription, mot de passe oublié, réinitialisation, installation, autorisation OAuth, erreurs) utilisent le layout `isolated`, sans barre latérale.

## Gabarits de page

1. **Page de données** (tableau de bord, historique, graphe, accueil, archivés, listes de l'administration) : toute la largeur utile (`max-w-6xl`). Les cartes et tuiles sont en grille dont le nombre de colonnes suit la largeur.
2. **Page de réglages** (profil, réglages d'un vivarium, paramètres suivis, création d'un vivarium) : une suite de **sections** séparées par un `Separator`, pas une pile de `Card`. Sur desktop, chaque section a deux colonnes : titre et description à gauche (1/3), contenu à droite (2/3) ; sur mobile, une seule. Une section a son propre bouton d'enregistrement. Les actions irréversibles ou qui retirent quelque chose (archiver, quitter) sont dans une dernière section « Zone sensible ».
3. **Page isolée** : une carte étroite centrée. C'est le seul gabarit en colonne étroite.

Chaque page commence par un **en-tête** (`PageHeader`) : titre, description facultative et actions. Les sections d'une page de réglages sont des `SettingsSection` (`danger` pour la zone sensible).

## Actions

- **Navigation** : un lien vers une autre page d'un vivarium est une section de la barre latérale, jamais un bouton dans la page.
- **En-tête** : au plus **une** action principale visible (« Nouveau relevé », « Partager », « Inviter »). Les autres actions de la page sont dans un menu `⋯` (`DropdownMenu`).
- **Lignes d'une liste ou d'un tableau** : un menu `⋯` par ligne plutôt qu'une suite de boutons. Une seule action peut rester un bouton si la ligne n'en a pas d'autre.
- **Actions destructives** (supprimer, retirer, quitter, révoquer) : dans un menu ou une zone sensible, toujours confirmées par un `AlertDialog`.
- **Actions réservées au propriétaire** : masquées pour un membre. La policy reste la garde ([11](features/11-sharing.md)).
- **Vivarium archivé** : un bandeau en haut de chaque page du vivarium, avec « Désarchiver » pour le propriétaire. Les actions d'écriture sont masquées ([04](features/04-vivariums.md)).
- **Nouveau relevé** sur mobile : bouton flottant en bas de l'écran sur le tableau de bord et les graphes ; le formulaire s'ouvre dans un `Drawer`. Sur desktop, bouton principal de l'en-tête et `Dialog` ([06](features/06-measures.md)).

## Identité visuelle

- **Accent unique** (`--primary`, indigo) pour toute l'application, dans les deux thèmes. Les couleurs des graphes (`--chart-*`) s'accordent avec lui.
- **Couleurs d'état** réservées aux plages cibles ([10](features/10-target-ranges.md)) : vert dans la plage, orange à surveiller, rouge hors limites. Rien d'autre ne les emploie.
- **Couleur du type de vivarium** (aquarium bleu ciel, terrarium ambre, paludarium émeraude) réservée à ce qui représente le vivarium : illustration par défaut, avatar du sélecteur. Elle ne colore ni les boutons ni les états.
- Le thème clair ou sombre suit le réglage du système (`prefers-color-scheme`).
- Un vivarium est représenté par sa photo ou, sans photo, par l'illustration de son type (`VivariumPicture`), jamais par des initiales.

## Composants

Composants de shadcn-vue (`inertia/components/ui/`, ajoutés avec `pnpm shadcn-vue add`) à préférer à un équivalent écrit à la main :

| Besoin | Composant |
|---|---|
| Navigation, sélecteur de bac, menu utilisateur | `Sidebar`, `DropdownMenu`, `Avatar` |
| Fil d'Ariane | `Breadcrumb` |
| Actions secondaires | `DropdownMenu` |
| Confirmation d'une action destructive | `AlertDialog` |
| Formulaire court sur desktop / mobile | `ResponsiveDialog` (`Dialog` / `Drawer`) |
| Liste sans contenu | `Empty` |
| Info-bulle d'une icône seule | `Tooltip` |
| Section de formulaire | `Field`, `FieldSet`, `Separator` |
