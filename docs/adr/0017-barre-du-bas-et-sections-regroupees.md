# 0017 — Barre du bas sur mobile et cinq sections

- **Statut** : acceptée (2026-12). Une sixième section, Photos, s'est ajoutée selon la règle ci-dessous ([22](../features/22-gallery.md))
- **Amende** : [ADR 0009](0009-navigation-sidebar.md), sur la navigation mobile et sur « une page = une section »

## Contexte
L'[ADR 0009](0009-navigation-sidebar.md) donne une entrée de la barre latérale à chaque page d'un vivarium, et ouvre cette barre dans un panneau sur mobile. Au fil des features, un vivarium est arrivé à **neuf sections**. Quatre servent à le configurer et s'ouvrent rarement (Paramètres suivis, Capteurs, Partage, Réglages) ; deux racontent la même chose sous deux angles (Historique, Journal). Sur téléphone, où se font la plupart des saisies, rien n'indique la section ouverte ni ce qui est dû tant que le panneau est fermé, et « Ajouter » n'existe que sur certaines pages.

Deux prototypes ont été comparés sur les gestes courants : le panneau latéral avec ses sections regroupées, et une barre d'onglets en bas de l'écran.

| Geste | Panneau latéral | Barre du bas |
|---|---|---|
| Saisir un relevé | 3 appuis | 3 appuis |
| Cocher une tâche | 4 | 3 |
| Changer de bac | 3 | 2 |

## Décision
- Un vivarium a **cinq sections** : Tableau de bord, À faire, Activité, Population, Réglages. Activité réunit Historique et Journal. Réglages réunit en **onglets** Général, Paramètres, Capteurs et Partage.
- Une nouvelle page d'un vivarium n'est plus une section par défaut : une page de configuration devient un onglet des Réglages, une page consultée régulièrement devient une section.
- **Sur mobile, dans un vivarium**, une **barre en bas** remplace le panneau latéral : Bac, À faire, Ajouter, Activité, Plus. Le reste est dans la feuille « Plus ». Une barre en haut porte l'accueil et le sélecteur de bac.
- **Sur mobile, hors d'un vivarium**, pas de barre du bas : ses entrées n'auraient pas de bac.
- **Sur desktop**, la barre latérale de la 0009 reste, avec le groupe global et les cinq sections.
- Les onglets des Réglages sont des **liens entre pages** : chacune garde son URL, son contrôleur et sa policy. Un membre n'a pas accès aux mêmes que le propriétaire, et une page unique devrait refaire ce tri.

Le détail est dans la [spec 19](../features/19-interface-redesign.md#navigation-04-adr-0017) et [ui.md](../ui.md).

## Alternatives écartées
- **Garder le panneau latéral sur mobile**, avec les sections regroupées : moins de travail, mais un appui de plus pour chaque changement de section, et ce qui est dû reste caché.
- **Barre du bas partout**, accueil et agenda compris : une barre dont le contenu change selon la page, ou des entrées sans effet hors d'un bac.
- **« Accueil » dans la barre ou dans « Plus »** : fait double emploi avec ⌂, toujours visible en haut.
- **« Population » dans la barre à la place d'« Activité »** : elle se consulte moins souvent, et cinq entrées sont le maximum lisible.
- **Une page Réglages unique avec `?tab=`** : des URL à rediriger, et quatre jeux de données et de droits dans un contrôleur.

## Conséquences
- « Ajouter » est disponible sur toutes les pages d'un vivarium sur mobile : ses données (paramètres suivis, catégories, habitants) doivent l'être aussi, chargées à l'ouverture de la fenêtre plutôt qu'avec chaque page.
- Le nombre d'éléments dus est calculé pour chaque page connectée, en un nombre constant de requêtes.
- Population et Réglages sont à deux appuis sur mobile.
- La barre du bas occupe de la hauteur : les pages et les fenêtres tiennent compte de la zone de sécurité de l'appareil (app installée).
