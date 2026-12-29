# 19 — Refonte de l'interface

## Objectif
Donner à AquaTracking une identité qui parle d'aquariums, en gardant une interface sobre, et rendre les gestes courants plus directs sur téléphone : une barre en bas de l'écran dans un bac, cinq sections au lieu de neuf, un seul « Ajouter ». Les règles visuelles et de navigation sont dans [ui.md](../ui.md), le choix de la navigation dans l'[ADR 0017](../adr/0017-barre-du-bas-et-sections-regroupees.md). Cette spec dit ce qui change page par page, et dans quel ordre.

La refonte montre autrement ce qui existe. Seule donnée ajoutée : la note de relevé, avec Activité ([20](20-activity.md)).

## User stories
- En tant qu'utilisateur, je veux reconnaître mon bac d'un coup d'œil, par sa photo ou par le dessin de sa cuve.
- En tant qu'utilisateur, je veux que seuls les problèmes soient en couleur, pour les voir tout de suite.
- En tant qu'utilisateur sur téléphone, je veux passer du tableau de bord à « À faire » ou à l'activité avec le pouce, sans ouvrir de menu.
- En tant qu'utilisateur, je veux ajouter un relevé, une entrée du journal ou une prévision avec le même bouton, où que je sois dans le bac.
- En tant qu'utilisateur, je veux savoir ce que j'ai à faire samedi prochain sans faire défiler des mois de répétitions.
- En tant qu'utilisateur, je veux voir l'évolution du nombre d'un habitant.

## Étapes
Une PR par étape, dans cet ordre. Une étape ne laisse jamais l'application entre deux navigations.

| Étape | Contenu | Critères |
|---|---|---|
| 1. Activité (livrée) | Historique et Journal deviennent une seule page, avec les mesures de capteur agrégées par jour. Elle a sa propre spec, la [20](20-activity.md), qui ajoute aussi la note de relevé | ACT-1 à 28 |
| 2. Jetons (livrée) | Couleurs, police, rayon des fenêtres. Le plateau et le tiroir arrivent avec leurs composants | UIX-1, 2 |
| 3. Composants (livrée) | Composants de shadcn-vue et « État de mesure » de [ui.md](../ui.md#composants), page de développement `/dev/styleguide` qui les montre. Les autres composants propres à l'application arrivent avec la première étape qui s'en sert, et s'ajoutent alors à cette page : barre du bas, sélecteur et mini-cuve (4), cuve, meuble, tuile et rangée d'agenda (5, la rangée étendue à l'étape 6), courbe en escalier (7) | UIX-3 |
| 4. Navigation (livrée) | Barre du bas, barre latérale, sélecteur, fenêtre « Ajouter », onglets des Réglages | UIX-4 à 13 |
| 5. Accueil et tableau de bord (livrée) | Cartes de l'accueil avec leur bilan, lignes « À faire » en nombres, cuve et meuble du tableau de bord, plage cible sur les tuiles, bloc « À faire » du tableau de bord | UIX-14 à 19 |
| 6. À faire et agenda (livrée) | Agenda sur les 7 prochains jours, « Plus tard » et « Sans date », lignes groupées par date, « Fait » en rond à cocher, onglets Routine et Prévu, agenda global avec le bac de chaque ligne et sans « Prévoir » | UIX-20 à 29 |
| 7. Population (livrée) | Registre avec dernier changement et mini-courbe en escalier, page d'un habitant avec synthèse et évolution, « Prévu » en colonne avec la rangée d'agenda | UIX-30 à 35 |
| 8. Graphes et réglages (livrée) | Liste des paramètres en titre du graphe, plages en segments, courbe et statistiques en tiroirs, légende ; sections des réglages, du profil et de la création d'un bac en tiroirs, guide Home Assistant replié | UIX-36, 37 |

**Toutes les étapes sont livrées : les specs 04 à 18 décrivent ce qui est en place.** Chaque étape a mis à jour, dans sa PR, les passages et les critères d'acceptation des anciennes specs qu'elle remplace ([liste](#critères-remplacés)). Une règle d'une ancienne spec que cette page ne cite pas ne change pas.

## Règles métier

### Navigation ([04](04-vivariums.md#navigation-adr-0009-adr-0017), [ADR 0017](../adr/0017-barre-du-bas-et-sections-regroupees.md))
- Un vivarium a **cinq sections** : Tableau de bord, À faire, Activité, Population, Réglages. La [22](22-gallery.md) en ajoute une sixième, Photos, entre Population et Réglages, dans la barre latérale comme dans la feuille « Plus ». La section Réglages est visible des membres et sur un vivarium archivé, puisqu'elle contient Capteurs et Partage.
- **Desktop** (à partir de 768 px) : la barre latérale, avec le sélecteur de bac, Accueil et Agenda, puis les sections. Elle se replie toujours en icônes.
- **Mobile, dans un vivarium** : une barre en bas, « **Bac** », « **À faire** », « **Ajouter** », « **Activité** », « **Plus** », et une barre en haut avec l'accueil (⌂) et le sélecteur de bac. « Plus » ouvre une feuille : Population, Photos et Réglages sous le nom du bac ; Agenda, Administration (administrateurs) et le compte sous « Tous les bacs ». « Plus » est actif sur Population, un habitant, Photos et Réglages.
- **Mobile, hors d'un vivarium** (accueil, agenda, archivés, création, profil, administration) : pas de barre du bas. L'accueil a son titre et son menu `⋯`, qui contient Agenda, « Bacs archivés (N) », Administration (administrateurs) et le compte. Les autres pages ont une barre en haut avec ⌂ et leur titre ; celles de l'administration ont en plus les onglets-liens Utilisateurs et Invitations, puisque la barre latérale, qui les garde sur desktop, n'existe pas sur mobile.
- **Changer de bac** garde la section ouverte : depuis « À faire », on arrive sur « À faire » de l'autre bac. Depuis un graphe, sur son tableau de bord ; depuis un habitant, sur sa page Population ; depuis un onglet des Réglages, sur le même onglet s'il est accessible, sinon le premier qui l'est ; depuis une page hors d'un bac, sur le tableau de bord.
- **Nombre dû** : « À faire » porte le nombre d'éléments dus du vivarium ouvert, dans la barre latérale et la barre du bas ; hors d'un vivarium, « Agenda » porte le total des vivariums en service. Ce sont les tâches et prévisions en retard et d'aujourd'hui, et les paramètres périmés et à mesurer : ni les projections, ni ce qui est dû plus tard aujourd'hui. À zéro, rien n'est affiché ; un vivarium archivé n'en a pas. Il est calculé à chaque visite, en un nombre constant de requêtes, et suit les mises à jour en direct sur les pages qui en ont ([16](16-live-updates.md)), pour les trois sujets ; un rechargement partiel qui ne le demande pas ne le recalcule pas.

### Fenêtre « Ajouter » ([13](13-log.md#fenêtre--ajouter-), [15](15-routine.md#fenêtre--prévoir-))
- « **Ajouter** » est l'action de toutes les pages d'un vivarium qui créent un relevé, une entrée ou une prévision : tableau de bord, graphe, À faire, Activité. Sur desktop, bouton principal de l'en-tête ; sur mobile, bouton du milieu de la barre du bas, présent sur **toutes** les pages du vivarium. Il est absent d'un vivarium archivé. Le bouton flottant « Ajouter », « Nouvelle entrée » du journal et « Prévoir » de la page « À faire » disparaissent.
- La fenêtre commence par trois choix : « **Relevé** », « **Entrée du journal** », « **Prévoir** ». La catégorie d'une entrée ou d'une prévision se choisit dans une **liste déroulante**. « Prévoir » garde « Une fois » ou « Régulièrement ».
- Elle s'ouvre sur « Prévoir » depuis la page « À faire », sur « Relevé » ailleurs. Depuis Activité filtrée sur le journal, elle s'ouvre sur « Entrée du journal ».
- Changer de choix garde ce que les choix ont en commun : la date et l'heure entre Relevé et Entrée du journal ; la catégorie, l'habitant et le commentaire entre Entrée du journal et Prévoir.
- Les champs, les validations et la règle « Réalise » ne changent pas. Après enregistrement, on revient sur la page d'où l'on vient, avec la fenêtre fermée, et non plus au tableau de bord ou à « À faire ». Une création depuis Activité (relevé ou entrée) y revient au début de la liste, avec le filtre seulement s'il laisse voir ce qui vient d'être créé ; une prévision, qui n'y figure pas, y revient avec l'onglet, le filtre et la date qu'on avait. Les autres retours des specs restent : page Population quand la fiche d'un habitant est supprimée, Activité avec son onglet, son filtre et sa date après la modification ou la suppression d'un relevé.
- Les **données** de la fenêtre (paramètres, catégories, tâches et prévisions à réaliser, habitants) sont chargées à son ouverture, « Fait » compris. Pendant ce temps, elle est ouverte et montre un chargement. Sans réseau : « Pas de connexion » et « Réessayer », dans la fenêtre ; après une erreur du serveur, « Une erreur est survenue » et « Réessayer ». Une fois chargées, la saisie reste possible si le réseau tombe, comme avant ([09](09-pwa.md)). Après un refus de validation, la fenêtre garde sa saisie et ses choix. Une mise à jour en direct ne recharge que des données déjà chargées.
- « Prévoir » est absent de la fenêtre ouverte sur un habitant (« Nouvelle entrée »), qui ne crée qu'une entrée du journal.

### Accueil ([04](04-vivariums.md#accueil), [14](14-measure-schedule.md#accueil-04), [15](15-routine.md#accueil-04-14))
- Titre « **Mes bacs** », menu `⋯`, action principale « Nouveau bac ».
- **Desktop** : « N bacs en service » en cartes sur deux colonnes, et une colonne « **À faire** » à droite, qui reste visible au défilement ; à partir de 1024 px, avec une seule colonne de cartes jusqu'à 1200 px, faute de place. Sans élément dû, la colonne « À faire » n'existe pas et les cartes prennent la largeur, sur trois colonnes dès 1280 px. **En dessous de 1024 px**, tablette comprise : « À faire » d'abord, puis les bacs en lignes compactes.
- Une **carte** montre la cuve du bac, à sa forme ([21](21-tank-shape-and-framing.md)), son nom, son type, son profil et son volume, puis son bilan : « N hors limites », « N à surveiller », ou « **Tout est dans la cible** » quand au moins un paramètre a un état, et que tous ceux qui en ont un sont dans la cible et **non périmés** : une valeur vieille de trois mois ne dit pas que le bac va bien. Sinon, rien. Puis une ligne discrète : le dernier envoi d'un capteur (« Capteur il y a 12 min » : la plus récente mesure de ses capteurs actifs), le dernier relevé, le partage. Une ligne compacte n'en garde que le partage. Les nombres d'éléments dus et « N cette semaine » n'y sont plus : ils sont dans la colonne « À faire » et l'agenda.
- Une **ligne « À faire »** par bac qui a au moins un élément dû, tout entière lien : mini-cuve, nom, « **3 en retard · 41 j** » (le plus long retard), puis « 1 aujourd'hui · 1 périmée · 2 à mesurer », sans les zéros. Elle ne donne plus les titres ni les paramètres. Ordre, destination, « Voir » et « Relevé » ne changent pas.

### Tableau de bord ([07](07-charts.md#tableau-de-bord-vivariumsid), [10](10-target-ranges.md#tableau-de-bord-07), [14](14-measure-schedule.md#tableau-de-bord-07))
- Le bac est vu de face : sa **cuve** (photo, ou dessin de son type), à la forme du bac ([21](21-tank-shape-and-framing.md)), posée sur un plateau, et dessous le **meuble**, dont chaque tuile est une case.
- Desktop : titre au nom du bac, description « Aquarium · eau douce · 120 L · depuis 3 mois ». Mobile : le nom n'apparaît qu'une fois, dans le sélecteur de la barre du haut, qui est alors le titre de la page.
- Une **tuile** garde ses informations et ajoute la plage cible, ou « Sans plage cible ». L'état « dans la cible » est **gris**, avec sa coche ; orange et rouge restent à « à surveiller » et « hors limites ». La mini-courbe affiche la **bande grise** de la plage cible, ce que la [10](10-target-ranges.md#tableau-de-bord-07) excluait : elle aide à lire une courbe sans axe. L'échelle de la mini-courbe ne change pas ; la bande est coupée au bord.
- Sur desktop, un bloc « **À faire** », à droite à partir de 1280 px et sous le meuble en dessous, reprend les éléments dus du bac, avec les mêmes gestes que la page « À faire », et un lien « Tout voir ». Sans élément dû : « Rien à faire aujourd'hui ». Pas de bloc sur mobile, où la barre du bas donne le nombre. Sur un vivarium archivé : « Bac archivé : pas d'échéance ».
- « Fait » depuis ce bloc revient au tableau de bord. Une mise à jour en direct recharge aussi ce bloc ([16](16-live-updates.md#pages-qui-se-mettent-à-jour)).
- La description du bac et les mentions de partage sont sous le meuble.

### À faire ([15](15-routine.md#page--à-faire--vivariumsidtodo))
Les trois onglets et leurs URL ne changent pas. L'agenda montre la semaine en entier, puis seulement la prochaine date de chaque chose.

#### Lignes
- La date est dans la marge gauche, écrite une fois par jour ; sur mobile, elle devient le titre du groupe (« Dimanche 20 déc. »).
- « **Fait** » est un **rond à cocher** à gauche de la ligne, au nom accessible « Fait : {titre} ». Il ouvre la même fenêtre qu'avant : rien n'est enregistré au premier appui. Quand la [15](15-routine.md#lignes) ne propose pas « Fait », l'icône de la catégorie prend sa place.
- Un paramètre dû a un « + » cerclé, au nom accessible « Relevé : {paramètre} », et sous son nom « Mesure périmée · dernière mesure il y a 2 mois », « À mesurer · … » ou « jamais mesuré ». Les précisions de la 15 restent : « Périmée dans N jours », « À mesurer à partir de 19:00 ».
- Sous le titre : la récurrence (ou « Une fois », ou « Prévu le 16 déc. » pour une prévision en retard), le commentaire, puis les consignes. Dans l'agenda, l'agenda global et le tableau de bord, chacun est limité à deux lignes ; si l'un des deux est coupé, « **Lire la suite** » les déplie en entier sur place et devient « Réduire ». Les onglets « Routine » et « Prévu » les montrent entiers.
- Un retard est une étiquette « **retard N j** », grise jusqu'à 7 jours, pleine et sombre au-delà. Jamais en orange ni en rouge.
- Une **projection** est en texte gris avec l'icône de répétition, sans rond ni menu. Le mot « Projection » disparaît de la ligne ; la légende « reviendra, si la précédente est faite » l'explique en tête de la semaine quand il y en a une. L'icône a ce texte pour nom accessible.
- Quand une ligne disparaît après « Fait », « Renoncer », « Supprimer » ou un relevé, le focus va à l'action de la ligne qui prend sa place (la suivante, sinon la précédente), sinon au titre de la page ou du bloc ; si elle est encore là, il revient sur elle.

#### Onglet « Agenda »
1. **Ce qui est dû** : « En retard », puis « Aujourd'hui » avec la date. Même contenu et même ordre que la section « À faire » d'avant. Sans rien : « Rien à faire aujourd'hui ».
2. **7 prochains jours** : de demain à J+7, **toutes** les occurrences, projections comprises, groupées par jour, dans l'ordre de la [15](15-routine.md#onglet--agenda-). Un jour sans ligne n'est pas affiché.
3. **Plus tard**, sous-titre « prochaine date seulement » : pour chaque tâche récurrente, sa **première** occurrence au-delà de J+7 et à partir de sa prochaine échéance (faite en avance le 23 décembre, une tâche du 1er du mois y est au 1er février, pas au 1er janvier), même si elle en a dans la semaine ou qu'elle est en retard ; chaque prévision datée au-delà de J+7 ; et les paramètres dont l'échéance est au-delà de J+7. Par date.
4. **Sans date** : les prévisions sans date, de la plus récente à la plus ancienne. Elles n'étaient que dans l'onglet « Prévu ».

- Un paramètre n'a que sa prochaine échéance, comme avant : la suivante dépend de la prochaine mesure.
- L'agenda est court et envoyé en une fois : le **défilement infini**, la limite de 12 mois, « Rien au-delà du » et les paramètres `?slice=` et `?slices=` disparaissent. Une date au-delà de 12 mois est affichée comme les autres.
- L'outil `list_agenda` des assistants ne change pas : il garde sa période et ses projections jour par jour.
- Rien de dû, à venir ni sans date : « Rien de prévu », avec « Prévoir » (sauf archivé).

#### Onglets « Routine » et « Prévu »
- **Routine** : les tâches en cours, groupées par prochaine date comme l'agenda, retards d'abord, avec l'icône de leur catégorie et sans « Fait », qui reste dans l'agenda. « Dernière fois », la section « Terminées » et leurs menus sont gardés.
- **Prévu** : les prévisions groupées par date, avec leur rond, puis « Sans date ».
- Sur un vivarium archivé, il n'y a pas d'échéance : Routine est une liste par titre, sans date, et Prévu garde ses dates sans retard, sans rond ni menu. Une tâche en cours sans échéance ([15](15-routine.md)) est à la fin de la liste, sans date.

### Agenda global ([15](15-routine.md#agenda-global-agenda))
- Même présentation pour tous les vivariums en service, avec une colonne de droite pour le bac (mini-cuve et nom) ; sur mobile, le nom du bac est sous le titre.
- **Pas d'action principale** : « Prévoir » et son champ « Bac » disparaissent, on prévoit depuis la page « À faire » d'un bac. « Fait », « Relevé » et le menu `⋯` de chaque ligne restent. Sans rien de dû ni à venir, l'état vide renvoie vers la page « À faire » d'un bac, comme avant.

### Population ([17](17-population.md#page--population--vivariumsidpopulation), [18](18-planned-inhabitants.md#page--population--vivariumsidpopulation))
- La page est un registre : Faune puis Flore, chacune avec son nombre d'habitants actuels, sans les habitants prévus. Une ligne garde ses informations et ajoute :
  - le **dernier changement** du nombre après la première entrée : « +1 il y a 30 j », « −2 il y a 5 j », ou « compté il y a 12 j » pour un comptage. C'est la dernière entrée, après la première, qui change le nombre, ou un comptage, même sans écart. Une naissance ou une mort sans nombre ne change pas le nombre : elle est ignorée. Un retrait de « tout » vaut moins ce qu'il a retiré. Les jours sont ceux du calendrier dans le fuseau de l'utilisateur, « aujourd'hui » le jour même ;
  - sur desktop, une **mini-courbe en escalier** du nombre après chaque entrée, à partir de deux entrées, en pointillés pour un habitant non compté. Elle a un point par entrée, dans l'ordre (instant, puis identifiant).
- « **Prévu** » passe dans une colonne à droite sur desktop, en premier sur mobile, avec les lignes de la page « À faire ». Les anciens habitants, les états vides et les habitants prévus suivent les règles des 17 et 18.

### Page d'un habitant ([17](17-population.md#page-dun-habitant-vivariumsidpopulationinhabitantid), [18](18-planned-inhabitants.md#page-dun-habitant-prévu-vivariumsidpopulationinhabitantid))
- Sous l'en-tête, le nombre actuel en grand (« individus · depuis le 3 oct. »), puis la **synthèse** de ses entrées : « **Arrivés** », « **Nés ici** », « **Morts** », « **Retirés** » (sommes des nombres de chaque mouvement), « **Écarts de comptage** » (somme signée) et « **Dernier comptage** » (date). Quand sa première entrée est un comptage (« Déjà présent »), la synthèse commence par « **Présents au départ** », le nombre de ce comptage : sans lui, 12 néons déjà là dont 2 sont morts donneraient « Morts 2 » et un nombre de 10 inexpliqué. Un chiffre nul ou sans objet n'est pas affiché. Un retrait de « tout » compte pour le nombre qu'il a retiré. Le premier comptage ne compte ni dans les écarts ni comme dernier comptage. Un habitant non compté n'a pas d'« Écarts de comptage », comme dans ses entrées ([17](17-population.md#nombre-adr-0015)). Une synthèse vide n'est pas affichée.
- « **Évolution** » : la courbe en escalier du nombre, sur un axe temporel réel, de la première entrée à aujourd'hui (ou au départ), à partir de deux entrées. En pointillés et avec la mention « estimation » pour un habitant non compté. Elle a une description textuelle pour les lecteurs d'écran. Chaque point a son mouvement et sa différence avec le nombre d'avant. Les entrées après le départ (nombre resté à 0) ne prolongent pas la courbe. Un habitant dont le nombre n'a jamais dépassé 0 n'a pas de courbe.
- La synthèse et la courbe portent sur **toutes** les entrées, pas sur la page affichée de la liste, et sont calculées par le serveur en un nombre constant de requêtes. Rien n'est stocké ([ADR 0015](../adr/0015-population-calculee-depuis-le-journal.md)).
- Puis les entrées (« Entrées N », le nombre total), 50 par page, et « Prévu » dans la colonne de droite (avant les entrées sur mobile). Un habitant prévu n'a ni synthèse ni courbe.
- « Nouvel habitant » et « Nouvelle entrée » restent des **boutons flottants** sur mobile, au-dessus de la barre du bas : ils font autre chose que son « Ajouter ».

### Graphe ([07](07-charts.md#graphe-dun-type-vivariumsidchartscode), [10](10-target-ranges.md#graphe-dun-type-07))
- La **liste déroulante des paramètres** tient lieu de titre visible, à gauche de l'en-tête ; le `h1` au nom du paramètre reste dans le HTML pour les lecteurs d'écran. Sans autre paramètre à choisir, il n'y a pas de liste et le `h1` est visible. Le focus reste sur la liste après un changement.
- Les **plages** sont des segments, qui restent des liens `?range=`. Leurs libellés sont courts (« 24 h », « 7 j », « 30 j », « 3 mois », « 6 mois », « 1 an », « Tout »), le libellé complet étant lu par les lecteurs d'écran. Elles tiennent sur une ligne à 390 px ; plus étroit, la rangée défile, jamais la page.
- La courbe est dans un tiroir, les **statistiques** dans un second : à droite et de même hauteur à partir de 1024 px, dessous sinon. En tête, la dernière valeur en grand, son état et sa marque de rythme, sa date et l'icône de sa source ; puis une ligne par statistique. Sur une plage sans mesure, l'état et la marque, qui ne dépendent pas de la plage, restent visibles avec le message.
- Sous la courbe, une **légende** avec un échantillon : plage cible (bande grise), limites d'alerte (pointillés) et, pour une série agrégée, moyenne et bande min–max.
- On y vient par une tuile du tableau de bord ou une ligne de capteur d'Activité. Le comportement (plages, agrégation, statistiques) ne change pas.

### Réglages ([04](04-vivariums.md#réglages), [05](05-tracked-measures.md), [11](11-sharing.md#page--partage--vivariumsidmembers), [12](12-sensors.md#page--capteurs--vivariumsiddevices))
- Une section, quatre onglets : « **Général** », « **Paramètres** », « **Capteurs** », « **Partage** ». Chaque onglet est un lien vers la page qui existe déjà : les URL, les policies et les redirections ne changent pas. L'entrée « Réglages » mène au premier onglet accessible.
- Général et Paramètres sont réservés au propriétaire et leurs onglets absents sur un vivarium archivé (la page Paramètres y reste lisible par son URL, comme avant) ; Capteurs et Partage sont visibles de tous.
- Général : Informations, Photo, Archiver le bac. Champs et confirmations de la [04](04-vivariums.md) inchangés.
- Le contenu de chaque section est dans un **tiroir** ; une liste (paramètres, capteurs, personnes) est elle-même le tiroir. Le profil et la création d'un bac suivent la même présentation.
- Les actions des onglets sont dans leur section, pas dans l'en-tête commun : « Nouveau capteur », « Partager » et « Ajouter » un paramètre sous le tiroir, en variante neutre et de largeur naturelle. « Enregistrer » reste une action principale.
- « Archiver le bac » et « Quitter ce bac » sont une dernière section au titre ordinaire, sans cadre rouge ni « zone sensible ».
- Photo : la photo de couverture est montrée avec son cadrage, « Cadrer », « Revenir au dessin » et un lien vers Photos, où se font les envois ([22](22-gallery.md#photo-de-couverture)). Partage : sous le nom, « Propriétaire », ou l'email et la date d'adhésion, qui passent à la ligne au lieu d'être coupés.
- Capteurs : le guide Home Assistant est **replié** par défaut (« Afficher le guide »), déplié dans la fenêtre du jeton. Ses blocs défilent horizontalement, avec un bouton « Copier » dans le coin.

### Hors périmètre
- Silhouette d'un habitant sur sa page : une feature à part, plus tard.
- Couleurs imitant les nuanciers des tests d'eau : elles varient d'une marque à l'autre et induiraient en erreur.
- Choix du thème par l'utilisateur : il suit toujours le système.

## Données
Aucune table ni colonne, sauf la note de relevé, ajoutée par la [20](20-activity.md#données).

## Routes et pages
`GET /dev/styleguide` (étape 3) : vitrine des composants, accessible sans connexion, 404 décidé à chaque requête quand l'application tourne en production (la même page qu'une URL inconnue ; avant la première installation, elle y renvoie comme toute page). Elle réutilise les vrais composants, sans copie. C'est un outil de développement : ses propres textes sont en français, écrits dans la page et non dans `resources/lang`, seule exception à la règle des deux langues. La route d'Activité est décrite dans la [20](20-activity.md#routes-et-pages). Aucune autre route nouvelle. `todo/index` et `agenda/index` n'acceptent plus `?slice=` ni `?slices=`.

Les écritures faites depuis une **fenêtre** (entrée, relevé, prévision, tâche récurrente) reviennent à la page qui l'a ouverte. Le champ `from` désigne cette page par une valeur d'une liste fixe, étendue aux nouvelles pages (tableau de bord, graphe et son paramètre, Activité et ses filtres, Réglages…), jamais par une URL : `dashboard` ; `chart` (`chart` : code du paramètre, `range`) ; `todo` (`tab`) ; `activity` (`activity` : contexte de la [20](20-activity.md#ajouter) ; `photo`, pour une action sur une photo jointe, [23](23-log-photos.md#plein-écran-depuis-une-entrée)) ; `population` ; `photos` (`tab`, `photo` : identifiant de la photo en plein écran, [22](22-gallery.md)) ; `inhabitant` (`inhabitant` : identifiant, `page` ; `photo`, de même) ; `settings` (`tab` : `general`, `tracked_measures`, `devices` ou `members`) ; `agenda`. Le serveur construit l'adresse, sur le vivarium concerné ou, pour `agenda`, celle de l'agenda global. Une valeur absente ou inconnue donne le retour d'avant.

## Critères d'acceptation

### Jetons et composants
- **UIX-1** Aucun fichier de l'interface n'emploie un jeton supprimé (`--chart-2` à `--chart-5`), et `--status-on-target` a la valeur du texte secondaire dans les deux thèmes.
- **UIX-2** La police est servie par l'instance : aucune page ne charge une ressource d'un autre domaine.
- **UIX-3** `/dev/styleguide` montre chaque composant dans ses états (pour un champ : normal, désactivé, en erreur), et répond 404 en production.

### Navigation
- **UIX-4** Toute page d'un vivarium, rendue par le serveur (SSR), a dans la barre latérale Accueil, Agenda et les six sections, dans l'ordre, avec la bonne entrée active ; « Population » l'est sur un habitant, « Tableau de bord » sur un graphe, « Réglages » sur ses quatre onglets.
- **UIX-5** Une page d'un vivarium a la barre du bas ; l'accueil, l'agenda, le profil et l'administration ne l'ont pas.
- **UIX-6** Un membre, et le propriétaire d'un vivarium archivé, ont « Réglages » avec seulement Capteurs et Partage ; l'entrée mène à Capteurs. Le propriétaire d'un vivarium en service a les quatre onglets, et l'entrée mène à Général.
- **UIX-7** « Ajouter » est absent de la barre du bas et des en-têtes d'un vivarium archivé.
- **UIX-8** *(à la main)* Agenda est dans le menu `⋯` de l'accueil et dans la feuille « Plus », même quand rien n'est dû. Administration est dans le menu `⋯` de l'accueil et dans la feuille « Plus » pour un administrateur, et n'y est pas pour un autre utilisateur.
- **UIX-9** Avec une tâche en retard, une prévision d'aujourd'hui, un paramètre périmé et un à mesurer, « À faire » porte 4 ; une projection, une tâche de demain et un paramètre dû plus tard aujourd'hui ne comptent pas. Un vivarium archivé n'a pas de nombre.
- **UIX-10** Hors d'un vivarium, « Agenda » porte la somme des nombres des vivariums en service que l'utilisateur voit, dont ceux dont il est membre ; aucun élément d'un vivarium qu'il ne voit pas n'y compte. Le nombre de requêtes d'une page est le même avec 1 et 10 vivariums.
- **UIX-11** *(à la main ; la règle qui choisit la page et la liste des bacs reçue par les pages ont un test)* Le sélecteur ouvert depuis « À faire » mène à « À faire » de l'autre bac ; depuis un graphe, à son tableau de bord ; depuis un habitant, à sa page Population ; depuis Général, à Capteurs pour un bac dont l'utilisateur n'est que membre.
- **UIX-12** Les données de la fenêtre « Ajouter » sont absentes du premier rendu de toute page d'un vivarium et présentes après leur rechargement partiel, avec les seules catégories valables pour lui. *(À la main)* Elle s'ouvre sur « Prévoir » depuis « À faire », sur « Relevé » depuis le tableau de bord ; un refus garde la saisie ; hors ligne, elle propose « Réessayer ».
- **UIX-13** Une entrée, un relevé ou une prévision créés depuis une page du vivarium reviennent sur cette page ; depuis Activité, une entrée ou un relevé reviennent au début de la liste, sans le filtre s'il cache l'élément créé, une prévision garde l'onglet, le filtre et la date. Une valeur `from` inconnue, ou une URL, donne le retour par défaut.

### Accueil et tableau de bord
- **UIX-14** La carte d'un bac dont un paramètre est hors limites et un à surveiller donne les deux nombres. « Tout est dans la cible » est affiché quand tous les paramètres qui ont un état sont dans la cible ; il ne l'est ni sans plage, ni quand l'un d'eux est périmé. La carte donne la date de la plus récente mesure de ses capteurs actifs, et rien sans capteur actif ou sans mesure.
- **UIX-15** La ligne « À faire » d'un bac avec deux tâches en retard de 41 et 3 jours et un paramètre périmé affiche « 2 en retard · 41 j » et « 1 périmée ».
- **UIX-16** Le nombre de requêtes de l'accueil est le même avec 1 et 10 vivariums.
- **UIX-17** Une tuile dont le paramètre a une plage cible l'affiche et la donne à sa mini-courbe ; sans plage, elle affiche « Sans plage cible ».
- **UIX-18** Le tableau de bord, rendu par le serveur (SSR), reçoit les éléments dus du bac dans l'ordre de la page « À faire », et rien d'un autre bac ; « Fait » depuis ce bloc y revient. Son nombre de requêtes est le même avec 1 et 10 tâches.
- **UIX-19** Sur un vivarium archivé, le bloc affiche « Bac archivé : pas d'échéance ».

### À faire et agenda
- **UIX-20** L'agenda, rendu par le serveur (SSR), donne ce qui est dû, puis les 7 prochains jours, puis « Plus tard », puis « Sans date ».
- **UIX-21** Une tâche « tous les jours » faite aujourd'hui a une ligne par jour de demain à J+7, la première seule étant réelle, et une seule dans « Plus tard », à J+8.
- **UIX-22** Une tâche hebdomadaire en retard est dans « En retard », a une projection dans la semaine et une dans « Plus tard ». Une tâche du 1er du mois faite le 23 décembre n'a qu'une ligne, au 1er février.
- **UIX-23** Une tâche dont la fin tombe dans la semaine n'a pas de ligne dans « Plus tard ».
- **UIX-24** Une prévision à J+7 est dans la semaine, à J+8 dans « Plus tard », à 18 mois aussi ; sans date, dans « Sans date ».
- **UIX-25** Un paramètre dont l'échéance tombe à J+3 est sur la ligne de mesures de ce jour ; à J+10, dans « Plus tard » ; il n'y a jamais qu'une ligne pour lui.
- **UIX-26** Une tâche que l'on ne peut pas encore faire n'a pas de « Fait » ; une projection n'a ni « Fait » ni menu.
- **UIX-27** L'onglet Routine groupe les tâches par prochaine date, retards d'abord, sans « Fait », avec « Dernière fois », puis « Terminées » ; sur un vivarium archivé, toutes y sont, par titre, sans date ni retard.
- **UIX-28** L'agenda global suit les mêmes règles pour tous les vivariums en service, chaque ligne avec son bac ; dans un jour, les lignes sont regroupées par bac. La page ne reçoit plus les données du champ « Bac » de « Prévoir ».
- **UIX-29** Le nombre de requêtes de l'agenda est le même avec 1 et 10 tâches, celui de l'agenda global avec 1 et 10 vivariums.

### Population
- **UIX-30** La ligne d'un habitant arrivé à 12 puis dont 2 sont morts il y a 5 jours affiche 10 et « −2 il y a 5 j » ; compté ensuite, « compté il y a N j » ; avec une seule entrée, aucun changement.
- **UIX-31** Les points de la mini-courbe sont les nombres après chaque entrée, dans l'ordre ; un habitant avec une seule entrée n'en a pas.
- **UIX-32** Avec 10 arrivés, 5 nés, 2 morts, puis un comptage à 12, la page d'un habitant donne Arrivés 10, Nés ici 5, Morts 2, Écarts de comptage −1, et pas « Retirés ». Avec un premier comptage à 12 puis 2 morts, elle donne Présents au départ 12 et Morts 2.
- **UIX-33** Avec 60 entrées, la synthèse et la courbe portent sur les 60, sur la première page comme sur la seconde.
- **UIX-34** Un habitant prévu n'a ni synthèse ni courbe ; un habitant non compté a la mention « estimation ».
- **UIX-35** Le nombre de requêtes de la page Population est le même avec 1 et 10 habitants, celui de la page d'un habitant avec 1 et 60 entrées.

### Graphes et réglages
- **UIX-36** La page d'un graphe, rendue par le serveur (SSR), a un titre au nom du paramètre et la liste déroulante avec ce paramètre choisi.
- **UIX-37** Chaque onglet proposé des Réglages est marqué comme actif sur sa page ; un membre qui ouvre l'URL de Général ou de Paramètres est refusé comme avant.

### Vérifiés à la main
Sur chaque PR d'interface : téléphone réel, clavier, thèmes clair et sombre, français et anglais, et les [alignements](../ui.md#alignements) de 360 à 1440 px.

### Critères remplacés
| Étape | Critères à modifier ou à retirer |
|---|---|
| 1 | [Liste de la spec 20](20-activity.md#critères-remplacés) |
| 4 | LOG-2, 30, 31 ; RTN-22, 48, 50, 56 ; POP-23, 29 ; PLI-17 |
| 5 | SCH-21, 32 ; RTN-29, 31, 38 |
| 6 | RTN-24, 25, 38, 40, 43, 44, 48 ; LIV-18, 23. Retirés : RTN-41 (→ UIX-21, 24), RTN-42 (→ UIX-29, LIV-18), RTN-49 (→ UIX-29) |
| 7 | POP-20, 22 ; PLI-15, 16 ; RTN-7, 14, 38, 54 |
| 8 | SCH-19 ; TGT-20 |
