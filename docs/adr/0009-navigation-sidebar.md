# 0009 — Navigation par barre latérale

- **Statut** : acceptée (2026-12), complétée par la [15](../features/15-routine.md) : groupe de navigation global ; amendée par l'[ADR 0017](0017-barre-du-bas-et-sections-regroupees.md) : barre du bas sur mobile et cinq sections

## Contexte
L'interface 2.0 a un header global (Administration, profil, déconnexion) et, dans le tableau de bord d'un vivarium, une rangée de boutons : Historique, Partage, Modifier, Paramètres suivis, Archiver, Nouveau relevé. La plupart de ces boutons mènent à une autre page du vivarium : ce sont des liens de navigation présentés comme des actions.

La [vision](../vision.md) prévoit plusieurs pages de plus par vivarium (journal, population, matériel, routine, puis les bilans du conseiller). Chaque feature ajouterait un ou deux boutons à cette rangée, qui ne tient déjà plus sur une ligne en mobile. Les pages de formulaire (profil, réglages) sont, elles, une colonne étroite centrée, y compris sur un écran large.

## Décision
- Les pages connectées sont rendues dans une **barre latérale** (`Sidebar` de shadcn-vue) qui remplace le header global. Sur mobile, elle s'ouvre dans un panneau (`Sheet`) depuis une barre supérieure.
- En haut, un **sélecteur de bac** : le vivarium en cours (photo ou illustration du type, nom), ou « Choisir un bac » hors d'un vivarium, et, dans son menu, les vivariums en service de l'utilisateur, puis « Archivés » et « Nouveau bac ».
- Sous le sélecteur, un **groupe global**, toujours affiché : Accueil et Agenda (tous les bacs). C'est la structure du bloc `sidebar-07` de shadcn-vue : une navigation principale, puis un groupe propre à l'élément choisi. Il remplace l'entrée « Tous les bacs » du sélecteur, qui cachait l'accueil derrière un menu.
- Puis les **sections du contexte** : celles du vivarium ouvert (une par page du vivarium), sous un intertitre qui porte son nom, ou celles de l'administration. Une nouvelle page d'un vivarium devient une section, pas un bouton.
- En bas, l'entrée Administration (administrateurs) et le menu de l'utilisateur (profil, déconnexion).
- Sur desktop, la barre se replie en icônes. Son état est un cookie lu par le serveur pour que le rendu SSR soit déjà dans le bon état.
- Les règles de placement des actions et les gabarits de page sont dans [ui.md](../ui.md).

## Alternatives écartées
- **Onglets sous l'en-tête du vivarium** : ne tiennent plus au-delà de 5 ou 6 sections, surtout en mobile, et laissent le header global inchangé.
- **Menus déroulants dans le header** (`NavigationMenu`) : cachent les sections derrière un survol ou un clic, sans montrer où l'on est.
- **Arborescence de tous les vivariums** dans la barre, chacun dépliable : illisible dès quelques vivariums, avec 8 à 10 sections chacun.
- **Rail d'icônes et second panneau** (bloc `sidebar-09` : Accueil, Agenda et une vignette par bac dans un rail, les sections du bac à côté) : la liste des bacs s'allonge sans limite dans le rail, comme l'arborescence ci-dessus, et deux colonnes alourdissent le panneau mobile.
- **Chargement de la liste des vivariums à l'ouverture du sélecteur** : un délai à chaque ouverture pour économiser une requête indexée par page.

## Conséquences
- Le middleware Inertia partage la liste des vivariums en service accessibles (identifiant, nom, type, image) à toutes les pages connectées : une requête de plus par page, sans requête par vivarium.
- Les pages d'un vivarium n'ont plus de boutons de navigation entre elles ; une feature qui ajoute une page à un vivarium ajoute une entrée à la barre latérale.
- Le tableau de bord n'est plus le point de passage vers les autres pages d'un vivarium.
