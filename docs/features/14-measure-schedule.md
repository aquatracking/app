# 14 — Rythme et péremption des mesures

> La [refonte de l'interface](19-interface-redesign.md) change l'accueil et le tableau de bord. Cette page décrit ce qui est en place tant que l'étape concernée n'est pas livrée.

## Objectif
Savoir quand refaire un test : pour chaque paramètre suivi, dire à quel rythme on le mesure et au bout de combien de temps sa dernière valeur ne dit plus rien du bac, puis voir sur l'accueil, les tuiles et les graphes ce qui est à mesurer. C'est le troisième point du problème de la [vision](../vision.md#le-problème) : « savoir quand le dernier test a été fait ».

## User stories
- En tant qu'utilisateur, je veux voir depuis l'accueil quels paramètres sont à mesurer, sur quels bacs.
- En tant qu'utilisateur, je veux que chaque paramètre suivi ait déjà un rythme raisonnable, sans rien régler.
- En tant qu'utilisateur, je veux resserrer le rythme d'un paramètre (nitrites pendant un cyclage) ou ne plus en avoir.
- En tant qu'utilisateur, je veux distinguer un test à refaire d'une valeur devenue trop vieille pour s'y fier.
- En tant que membre d'un bac partagé, je veux voir ce qui est à mesurer comme le propriétaire.
- En tant qu'utilisateur, je veux que mon assistant sache ce qui est à mesurer et règle ces durées.

## Règles métier

### Rythme, échéance et péremption ([CONTEXT](../CONTEXT.md#mesures))
- Chaque mesure suivie a deux durées, toutes deux **facultatives**, en nombre entier de jours, de 1 à 365 :
  - le **rythme** : au bout de combien de jours elle est à mesurer de nouveau ;
  - la **péremption** : au bout de combien de jours sa dernière valeur n'est plus représentative de l'état du bac.
- Renseignées toutes les deux, le rythme ne dépasse pas la péremption ; l'égalité est permise. Chacune peut être renseignée seule.
- L'**échéance** d'une mesure suivie (`dueAt`) est l'instant de sa dernière valeur plus son rythme. Sans rythme, sans aucune mesure, ou sur un vivarium archivé, il n'y a pas d'échéance.
- Un jour vaut **24 heures** : les deux durées s'ajoutent à l'instant de la dernière valeur, sans passer par le fuseau de l'utilisateur. Le propriétaire, les membres et un assistant voient donc la même chose au même moment. Une mesure prise à 18:00 la veille d'un passage à l'heure d'été a, avec un rythme d'un jour, son échéance à 19:00 heure locale le lendemain.
- La **dernière valeur** est celle du tableau de bord ([07](07-charts.md)) : la mesure la plus récente du type sur le vivarium, quelle que soit sa source. Une mesure envoyée par un capteur repousse l'échéance comme un relevé ([12](12-sensors.md)). C'est l'inverse du **dernier relevé** des cartes et de `list_vivariums`, qui ne compte que les mesures manuelles : le dernier relevé dit quand on a testé à la main, le niveau dit si l'on connaît encore l'état du bac.
- Corriger, déplacer ou supprimer un relevé, ou supprimer une période de mesures d'un capteur, change la dernière valeur et donc l'échéance : rien n'est figé au moment de la mesure.

### À mesurer et périmée
- Le **niveau** d'une mesure suivie (`dueStatus`) est calculé à chaque lecture, à l'instant de la requête. Cet instant est celui de l'application (`DateTime.now()`), pris une fois par requête HTTP ou par appel d'outil et partagé par tout ce qu'elle calcule, jamais le `now()` de PostgreSQL : la ligne « À faire » et la carte d'un même bac ne peuvent pas diverger, et les tests figent l'horloge :
  - **périmée** (`stale`) : elle a une péremption et une dernière valeur, et l'instant présent est à la péremption ou après (instant de la dernière valeur plus la péremption) ;
  - **à mesurer** (`due`) : sinon, elle a un rythme et, soit l'instant présent est à l'échéance ou après, soit elle n'a encore aucune mesure ;
  - aucun niveau sinon.
- Exemples, avec une dernière valeur le 1er à 18:00 :
  - rythme 7, péremption 14 : aucun niveau jusqu'au 8 à 17:59, « à mesurer » du 8 à 18:00 au 15 à 17:59, « périmée » à partir du 15 à 18:00 ;
  - rythme 7 seul : « à mesurer » à partir du 8 à 18:00, jamais « périmée » ;
  - péremption 14 seule : aucun niveau jusqu'au 15 à 17:59, puis « périmée », sans passer par « à mesurer » ;
  - rythme 7 et péremption 7 : aucun niveau jusqu'au 8 à 17:59, puis « périmée » : avec deux durées égales, une mesure suivie déjà mesurée n'est jamais « à mesurer ».
- Une mesure suivie **sans aucune mesure** est « à mesurer » si elle a un rythme, et n'est jamais « périmée » : il n'y a pas de valeur qui puisse l'être. Avec une péremption seule, elle n'a pas de niveau.
- Le niveau ne change pas l'**état** ([10](10-target-ranges.md)) : une valeur périmée garde son état « hors limites » ou « à surveiller », et ses pastilles sur l'accueil. Les deux informations s'affichent ensemble.
- Un vivarium **archivé** n'a ni échéance ni niveau, nulle part : ses mesures suivies gardent leurs durées, affichées mais sans effet. Désarchivé, ses niveaux sont de nouveau calculés.
- Un type qui n'est plus suivi n'a ni durée ni niveau.
- Le niveau ne dit pas si un capteur s'est tu : une sonde muette depuis deux heures est une panne d'appareil, pas un test à refaire. C'est une feature de la [feuille de route](../vision.md#mesures).

### Durées par défaut
- Le catalogue ([ADR 0005](../adr/0005-catalogue-types-de-mesure-fixe.md)) donne à chaque type de mesure un rythme et une péremption par défaut, calés sur un **bac rodé**. Une seule valeur par type : elle ne dépend ni du type d'eau ni du climat. Pendant un cyclage, l'utilisateur resserre lui-même les nitrites et l'ammoniac.

| Rythme | Péremption | Types |
|---|---|---|
| 1 jour | 2 jours | `temperature`, `humidity` |
| 7 jours | 14 jours | `no3`, `salinity`, `specific_gravity`, `conductivity` |
| 14 jours | 30 jours | `ph`, `kh`, `po4`, `ca`, `mg` |
| 30 jours | 60 jours | `gh`, `no2`, `nh3`, `fe`, `co2` |
| aucun | aucune | `illuminance` |

- Dans un bac rodé, les nitrites et l'ammoniac restent à zéro et se testent rarement ; ce sont les nitrates qui montent et déclenchent le changement d'eau. La conductivité se lit en un instant avec un appareil et révèle une dérive brutale. La luminosité ne se remesure pas à intervalle régulier.
- Les durées par défaut sont **copiées** dans la mesure suivie, puis appartiennent à l'utilisateur : changer le catalogue ne modifie aucune durée enregistrée. Copie à la création du vivarium, pour ses mesures suivies par défaut, et à l'ajout d'une mesure suivie ([05](05-tracked-measures.md)), comme les valeurs recommandées ([10](10-target-ranges.md)).
- Elles sont dans le code, pas en base. Un type retiré garde les siennes : il n'est plus proposé à l'ajout, elles ne servent donc qu'au bouton « Durées par défaut » de ses mesures suivies existantes.
- La **migration** donne à chaque mesure suivie existante les durées par défaut de son type, sur les vivariums en service comme archivés, contrairement aux plages de la [10](10-target-ranges.md) : sans cela, la feature serait invisible sur les instances déjà installées. À la mise à jour, l'accueil affiche donc tout ce qui n'a pas été mesuré récemment. La migration porte ses propres valeurs, celles du catalogue à sa date : elle ne lit pas le catalogue, qui peut changer ensuite ([data-model](../data-model.md#tracked_measures)).
- Changer le type d'eau ou le climat d'un vivarium ne touche pas aux durées (comme TRK-15).

### Réglage des durées
- Sur la page des mesures suivies ([05](05-tracked-measures.md)), le résumé de chaque ligne indique ses durées après celui de ses plages, inchangé (« cible ≤ 25 · alerte ≤ 50 mg/L · tous les 7 jours · périmée après 14 jours », « Aucune plage · tous les jours », « Aucune plage · périmée après 30 jours »). Sans durée, le résumé est celui de la [10](10-target-ranges.md).
- Le dialogue des plages ([10](10-target-ranges.md)) règle aussi les durées. Son entrée de menu, son titre et sa notification d'enregistrement deviennent « Plages et rythme » (« Ranges and schedule ») : « Plages et rythme de {nom} enregistrés ». Le lien du menu `⋯` de l'en-tête du graphe prend le même libellé.
- Le dialogue a deux groupes, chacun sous un titre. « Plages » contient les deux sous-groupes de la [10](10-target-ranges.md), inchangés (« Plage cible », « Limites d'alerte »). « Rythme et péremption » contient deux champs de plus, l'un sous l'autre : « À mesurer tous les » et « Périmée après », chacun un libellé au-dessus d'un champ court suivi du mot « jours », avec le clavier numérique sur mobile. Un champ vide = pas de durée.
- Son titre garde le nom du paramètre : « Plages et rythme de {nom} ». Sa description remplace celle de la 10 : elle garde ce que sont la plage cible et les limites d'alerte, et ajoute que, passé le rythme, le paramètre est à mesurer et que, passé la péremption, sa valeur n'est plus fiable. Sur la page des mesures suivies, le titre de section « Ordre et plages » devient « Ordre, plages et rythme », et la description de l'ajout dit que le paramètre arrive avec ses plages recommandées et ses durées par défaut.
- Un bouton « Durées par défaut » remplit les deux champs avec celles du catalogue, sans enregistrer, si le type en a : il est absent pour la luminosité. Il est à côté du titre de son groupe, comme « Valeurs recommandées » à côté de celui des plages ([10](10-target-ranges.md)) : chaque bouton est près des champs qu'il remplit, et le pied du dialogue ne garde qu'« Annuler » et « Enregistrer ». Le serveur envoie ces valeurs avec la page : le formulaire n'a pas de copie du catalogue.
- Enregistrer remplace les quatre bornes et les deux durées de la mesure suivie : la requête porte toujours les six champs, vides pour une valeur absente ; une requête à laquelle manque l'un des six est refusée et rien n'est modifié, comme pour une borne aujourd'hui. Une durée s'écrit en chiffres seulement, espaces de début et de fin retirés : « 7 » est accepté, « 1,5 », « 7.0 » et « abc » sont refusés. Les erreurs de validation sont affichées sous le champ concerné : une durée qui n'est pas un entier de 1 à 365 sous son champ, un rythme supérieur à la péremption sous le champ de la péremption (comme une borne haute dans la [10](10-target-ranges.md)).
- Réservé au propriétaire, comme les plages ([11](11-sharing.md)). Sur un vivarium **archivé**, les durées sont affichées mais pas modifiables, et leur modification est refusée par la route (SCH-4).
- **Retirer** une mesure suivie perd ses durées : la réajouter lui redonne celles du catalogue. La confirmation du retrait ([10](10-target-ranges.md)) est aussi demandée quand l'une de ses durées diffère de celle du catalogue, une durée absente comptant comme une valeur (une durée effacée diffère d'un défaut ; la luminosité sans durée ne diffère pas). Son texte est le même dans tous les cas : les mesures sont conservées, mais les plages, le rythme et la péremption du paramètre seront perdus. Comme pour les plages, ce choix se fait dans le navigateur et n'a pas de test fonctionnel.

### Tableau de bord ([07](07-charts.md))
- Une tuile dont la mesure suivie a un niveau affiche une **marque** : une icône et le libellé du niveau (« à mesurer », « périmée »). Elle est sur la ligne de la pastille de l'état ([10](10-target-ranges.md)), après elle, ou seule sur cette ligne sans état : les deux informations se lisent au même endroit. Une tuile sans mesure affiche la marque « à mesurer » de la même façon, au-dessus de « Aucune mesure ».
- La dernière valeur d'une tuile périmée est atténuée (couleur du texte secondaire `muted-foreground`, graisse normale), et sa mini-courbe passe de la couleur d'accent à cette même couleur : on voit que le chiffre n'est plus fiable avant de lire la marque. Une valeur à jour ou à mesurer garde son rendu : aucune valeur n'est colorée pour dire qu'elle est à jour.
- La grille des tuiles a une colonne, puis deux à partir de 31 rem de large, puis trois à partir de 46 rem, au lieu des deux, trois et quatre colonnes d'avant cette feature : la pastille et la marque tiennent ainsi sur une ligne. Le nombre de colonnes suit la largeur de la grille elle-même (requête de conteneur), pas celle de la fenêtre, qui ignore la barre latérale.
- En une colonne, la tuile est **compacte** : à gauche le nom, puis la pastille et la marque ; à droite la dernière valeur, puis l'ancienneté avec l'icône de capteur et la variation, comme sur la tuile habituelle ; dessous, si la mesure suivie a au moins deux mesures sur 30 jours, la mini-courbe en pleine largeur. Elle n'a ni hauteur minimale, ni ligne réservée à la pastille : sans état ni niveau, le nom est seul à gauche. Sur un écran très étroit, la marque peut passer sous la pastille. Sans mesure, « Aucune mesure » est à droite. Plusieurs tuiles restent visibles sur un écran de téléphone.
- La marque n'emploie pas les couleurs d'état, réservées aux plages cibles ([ui.md](../ui.md#identité-visuelle)) : « à mesurer » est un badge en contour, au texte de la couleur du texte secondaire, « périmée » un badge plein neutre, au texte de la couleur du texte. Ni l'un ni l'autre n'emploie la couleur d'accent, et aucun ne pèse plus qu'une pastille d'état : une valeur vieille est moins grave qu'une valeur hors limites. Leurs libellés prennent une majuscule, comme ceux des pastilles (« À mesurer », « Périmée ») ; dans une phrase (carte de l'accueil, résumé), ils restent en minuscules, comme dans le glossaire. Ce sont des `Badge` ([ui.md](../ui.md#composants)), variante `outline` pour « à mesurer » et `secondary` pour « périmée », avec les icônes lucide `Clock` et `Hourglass`, distinctes de celles des états et du capteur. La couleur n'est jamais la seule information. Lisible en thème clair et sombre. Cette apparence se vérifie à l'œil, pas par un test fonctionnel.
- La pastille de l'état reste affichée sur la même tuile, y compris pour une valeur périmée.
- Le nombre de requêtes reste constant (CHT-3) : le niveau se calcule depuis la dernière valeur déjà lue.

### Graphe d'un type ([07](07-charts.md))
- À côté du titre, après la pastille de l'état ([10](10-target-ranges.md)), la **marque du niveau** de la mesure suivie, la même que sur sa tuile, quelle que soit la période affichée. La pastille et la marque forment un groupe : faute de place, elles passent ensemble sous le titre. Elle n'est pas dans les statistiques : celles-ci portent sur la plage et disparaissent quand la plage n'a aucune mesure, ce qui est justement le cas d'une valeur périmée depuis plus longtemps que la plage.
- Un type suivi qui n'a aucune mesure et a un rythme porte la marque « à mesurer ».
- Pas de marque pour un type qui n'est plus suivi, ni sur un vivarium archivé.
- La page lit la dernière mesure du type, avec son instant, hors de la plage affichée, dès que la mesure suivie a une borne ou une durée.

### Accueil ([04](04-vivariums.md))
- Au-dessus des cartes, une liste **« À faire »** a une ligne par vivarium en service qui a au moins une mesure suivie avec un niveau, ou une tâche récurrente ou une entrée prévue due ([15](15-routine.md#accueil-04-14)).
- Une ligne donne le nom du vivarium et ses types de mesure, regroupés par niveau sous le libellé du niveau : d'abord « périmées », puis « à mesurer », chaque groupe dans l'ordre des mesures suivies et sur sa propre ligne de texte (« périmées : NO₃ », puis « à mesurer : pH, KH »).
- Les types y sont écrits par leur **libellé court**, ajouté par cette feature à chaque type de mesure dans `resources/lang/{fr,en}/measure_types.json` (clé `short`, à côté de `label`) : le symbole quand le libellé en a un (« NO₃ » pour « Nitrates (NO₃) », « KH », « GH », « NO₂ », « NH₃ », « PO₄ », « Ca », « Mg », « Fe »), sinon le libellé lui-même (« Température », « pH », « Salinité », « Densité », « CO₂ », « Conductivité », « Humidité », « Luminosité »). Il ne sert que dans cette liste : les tuiles, les graphes et les formulaires gardent le libellé.
- Les vivariums qui ont au moins une mesure suivie périmée, ou un élément en retard ([15](15-routine.md#accueil-04-14)), viennent en premier ; à égalité, par nom, comme les cartes.
- La liste est une carte bordée, sous le titre « À faire » ; chaque ligne montre l'image du vivarium (`VivariumPicture`), son nom et ses types, qui passent à la ligne faute de place. Une ligne se termine par le libellé « Relevé » précédé de l'icône `Plus`, avec l'apparence d'un bouton `outline` mais sans en être un : la ligne tout entière est un seul lien, sans lien ni bouton imbriqué. Il annonce un effet différent de celui de la carte. Cliquer sur la ligne ouvre le tableau de bord du vivarium avec la fenêtre « Ajouter » ouverte sur « Relevé » ([13](13-log.md#fenêtre--ajouter-)) : `vivariums.show` avec `?add=reading`. Un relevé couvre plusieurs paramètres en une fois : une ligne par bac correspond à un geste. Le paramètre est lu une fois la page montée, pour que le rendu du serveur et celui du navigateur concordent, et retiré de l'URL dès qu'il est lu : recharger la page, ou revenir en arrière après avoir enregistré le relevé, ne rouvre pas la fenêtre. Il est ignoré sur un vivarium archivé, qui n'a pas de fenêtre « Ajouter ». L'ouverture se fait dans le navigateur et n'a pas de test fonctionnel. Une ligne qui contient une tâche ou une prévision mène à la page « À faire » du vivarium et se termine par « Voir » ([15](15-routine.md#accueil-04-14)).
- Les vivariums dont l'utilisateur est membre y figurent comme les siens ([11](11-sharing.md)). Les vivariums archivés n'y figurent jamais.
- Si aucun vivarium n'a de niveau, ni de tâche ou de prévision due ([15](15-routine.md#accueil-04-14)), la liste n'est pas affichée.
- La carte d'un vivarium en service indique, en texte au-dessus de la date du dernier relevé, le **nombre de mesures suivies de chaque niveau** : d'abord les périmées, puis celles à mesurer, chacune avec l'icône de sa marque (« 1 périmée · 3 à mesurer »). Sans cela, un bac dont toutes les valeurs sont dans la cible mais vieilles de trois mois aurait une carte sans aucun signe. Un niveau sans mesure suivie n'est pas écrit. Les éléments en retard et d'aujourd'hui les précèdent, et « N cette semaine » suit ([15](15-routine.md#accueil-04-14)). Ce texte vient après la mention de partage ([11](11-sharing.md)) et avant le dernier relevé ; les lecteurs d'écran lisent « 1 paramètre périmé », « 3 paramètres à mesurer », comme pour les pastilles.
- Les pastilles des états ([10](10-target-ranges.md#accueil-04)) passent dans le coin supérieur droit de l'image de la carte, dans un conteneur au fond opaque et bordé qui les garde lisibles sur une photo, les pastilles elles-mêmes restant celles de la 10 : le nom du vivarium garde toute la largeur. Elles gardent leur texte pour les lecteurs d'écran, lu après le nom du vivarium.
- Le nombre de requêtes de l'accueil reste constant (TGT-15). La requête qui lit la dernière valeur de chaque mesure suivie des vivariums affichés ([data-model](../data-model.md#requêtes-clés)) est modifiée : elle donne aussi l'instant de cette valeur et le code du type, est triée par position, et couvre les mesures suivies qui ont une borne **ou une durée**, y compris celles qui n'ont encore aucune mesure.
- Les tâches récurrentes et les entrées prévues y sont ajoutées par [15](15-routine.md#accueil-04-14) ; la liste accueillera plus tard les capteurs silencieux ([feuille de route](../vision.md#mesures)).

### Historique ([06](06-measures.md))
- Rien ne change : l'historique montre des valeurs passées, pas ce qui reste à faire.

### Assistants ([08](08-mcp.md))
- `get_vivarium` renvoie, pour chaque mesure suivie : `measureEveryDays` et `staleAfterDays` (`null` si absente), `dueAt` (l'échéance, en UTC et en heure locale comme les autres instants ; `null` sans rythme ou sans mesure) et `dueStatus` (`due`, `stale` ou `null`). Sur un vivarium archivé, `dueAt` et `dueStatus` sont `null`.
- `list_vivariums` renvoie, pour chaque vivarium, `dueTypes` et `staleTypes` : les codes de ses types à mesurer et de ses types périmés, dans l'ordre des mesures suivies, comme la liste « À faire ». Un assistant répond à « qu'ai-je à tester ? » en un appel. Les deux listes sont vides pour un vivarium archivé. Elles viennent de la requête de l'accueil, appelée une fois pour tous les vivariums en service : pas de requête par vivarium. L'objet vivarium de `get_vivarium` ne les porte pas : chaque mesure suivie y a son `dueStatus`.
- `set_target_range` accepte deux champs de plus, `measureEveryDays` et `staleAfterDays` :
  - il faut au moins un des six champs ; le message du refus devient « Indiquez au moins une borne ou une durée à modifier. » (« Provide at least one bound or duration to change. ») ;
  - un champ absent laisse la durée inchangée ; `null` l'efface ; un entier la remplace ;
  - mêmes règles que le dialogue, appliquées aux durées qui résultent de la modification (entier, de 1 à 365, rythme au plus égal à la péremption). Le schéma de l'outil déclare les deux durées comme des nombres pouvant être `null`, comme les bornes : l'entier et l'intervalle sont contrôlés par le validator, pour que le refus soit dans la langue de l'utilisateur et non celui du SDK ([08](08-mcp.md)). L'erreur d'ordre est signalée sur `staleAfterDays`, même quand seul le rythme a été envoyé : un rythme envoyé seul est comparé à la péremption enregistrée, et inversement ;
  - mêmes refus que pour les bornes : type non suivi, vivarium archivé, membre (« Réservé au propriétaire du bac », [11](11-sharing.md)) ;
  - résultat : la mesure suivie avec ses bornes, son état, ses durées, son échéance et son niveau.
- `get_series` ne change pas : il ne renvoie ni durée ni niveau.
- L'outil garde son nom : le renommer couperait les assistants déjà connectés. Sa description dit qu'il règle aussi le rythme et la péremption.
- Effacer une durée ne supprime aucune donnée : un assistant ne supprime toujours rien.

### Ajouts à la feature 08
- Écran de consentement : la description du droit `write`, qui ne citait que les relevés et le journal, cite désormais aussi le réglage des plages cibles, du rythme et de la péremption. Les libellés « Lecture et saisie » / « Read and write » restent inchangés.
- Les instructions du serveur MCP disent que `list_vivariums` indique ce qui est à mesurer ; les descriptions de `list_vivariums`, `get_vivarium` et `set_target_range` citent le rythme et la péremption.

## Données
- `tracked_measures` : colonnes `measure_every_days` et `stale_after_days`, avec leurs contraintes `CHECK` (de 1 à 365, rythme au plus égal à la péremption) ([data-model](../data-model.md#tracked_measures)) ; `vivariums` (relu sous verrou partagé pour revérifier `archived_at`, comme pour les plages).
- Catalogue : champ `schedule` par type (dans le code, pas en base).
- En lecture : `measures` (dernière valeur et son instant), `measure_types`, `vivarium_members` (vivariums de l'accueil).

## Routes et pages
Aucune route nouvelle. `tracked_measures.update` (`PUT /vivariums/:id/tracked-measures/:trackedMeasureId`, [10](10-target-ranges.md)) reçoit les deux durées en plus des quatre bornes. `vivariums.show` accepte `?add=reading`, lu par la page seulement.

Pages modifiées : `tracked_measures/index` (résumé, dialogue, confirmation du retrait), `vivariums/show` (marque des tuiles, valeur périmée atténuée, grille et tuile compacte, ouverture de la fenêtre « Ajouter » par `?add=reading`), `charts/show` (marque à côté du titre, libellé du lien « Plages et rythme »), `vivariums/index` (liste « À faire », nombre par niveau sur les cartes, pastilles d'état sur l'image).

## Critères d'acceptation

### Durées et validation
- **SCH-1** Enregistrer un rythme et une péremption sur une mesure suivie les conserve ; un champ vide enregistre une durée absente ; les quatre bornes envoyées dans la même requête sont enregistrées elles aussi.
- **SCH-2** Une durée de 0, de 366, négative ou non entière (« 1,5 », « 7.0 », « abc ») est refusée avec un message sur le champ concerné, et rien n'est modifié ; 1 et 365 sont acceptés. Une requête à laquelle manque l'un des six champs est refusée et rien n'est modifié.
- **SCH-3** Un rythme supérieur à la péremption est refusé avec un message sur le champ de la péremption, et rien n'est modifié ; un rythme égal à la péremption, un rythme seul et une péremption seule sont acceptés. La base refuse aussi un rythme supérieur à la péremption et une durée hors de 1 à 365 (contraintes `CHECK`).
- **SCH-4** Modifier les durées d'une mesure suivie d'un vivarium archivé est refusé, et rien n'est modifié ; un membre du vivarium est refusé avec une notification ; la route répond 404 pour le vivarium d'un autre utilisateur.

### Durées par défaut
- **SCH-5** Un aquarium d'eau douce créé a, sur chacune de ses mesures suivies, les durées par défaut de son type (température 1 et 2, NO₃ 7 et 14, pH et KH 14 et 30, GH et NO₂ 30 et 60) ; un aquarium d'eau de mer a 7 et 14 sur la salinité, 14 et 30 sur PO₄, Ca et Mg ; un terrarium a 1 et 2 sur la température et l'humidité.
- **SCH-6** Ajouter la conductivité ou la densité à un vivarium lui donne 7 et 14 ; NH₃, le fer ou le CO₂, 30 et 60 ; la luminosité, aucune durée.
- **SCH-7** Retirer une mesure suivie dont les durées ont été modifiées puis la réajouter lui redonne les durées par défaut, pas les anciennes.
- **SCH-8** Changer une durée par défaut dans le catalogue ne modifie pas les durées déjà enregistrées ; changer le type d'eau ou le climat d'un vivarium non plus.
- **SCH-9** La page des mesures suivies, rendue par le serveur (SSR), envoie pour chaque mesure suivie ses deux durées et les durées par défaut de son type, et aucune durée par défaut pour la luminosité.
- **SCH-10** Après la migration, une mesure suivie qui existait avant elle a les durées par défaut de son type, sur un vivarium en service comme sur un vivarium archivé, et aucune pour la luminosité ; annuler la migration retire les deux colonnes. Le test annule les migrations jusqu'à celle-ci incluse, sans régénérer `database/schema.ts`, insère des mesures suivies par SQL, puis rejoue tout : c'est le premier test du projet qui exerce une migration, hors de la transaction globale des autres tests ([architecture](../architecture.md)).

### Niveau
- **SCH-11** Avec un rythme de 7 jours et une péremption de 14, une dernière valeur vieille de 7 jours moins une minute n'a pas de niveau, de 7 jours exactement elle est « à mesurer », de 14 jours moins une minute encore « à mesurer », de 14 jours exactement « périmée ».
- **SCH-12** Avec un rythme seul, une dernière valeur vieille d'un an est « à mesurer » ; avec une péremption seule de 14 jours, une dernière valeur de 10 jours n'a pas de niveau et une de 14 jours est « périmée » ; avec un rythme et une péremption de 7 jours tous les deux, une dernière valeur de 7 jours est « périmée » ; sans aucune durée, pas de niveau.
- **SCH-13** Une mesure suivie sans aucune mesure est « à mesurer » si elle a un rythme, qu'elle ait une péremption ou non, et n'a pas de niveau avec une péremption seule.
- **SCH-14** Un jour vaut 24 heures, sans fuseau : pour un utilisateur en `Europe/Paris`, une dernière valeur le 27 mars 2027 à 18:00 heure locale (17:00 UTC) avec un rythme d'un jour n'a pas de niveau le 28 mars à 18:59 heure locale et est « à mesurer » à 19:00 (17:00 UTC), le passage à l'heure d'été ayant eu lieu dans la nuit. Au même instant, un membre en `America/Toronto` a le même niveau que le propriétaire.
- **SCH-15** Une mesure envoyée par un capteur repousse l'échéance comme un relevé : une mesure suivie dont la dernière valeur manuelle a dépassé son rythme n'a plus de niveau, sur sa tuile comme dans la ligne « À faire », après l'envoi, à l'instant présent, d'une mesure de capteur du même type.
- **SCH-16** Supprimer le dernier relevé d'un type ramène l'échéance à celle de la mesure précédente : la mesure suivie redevient « à mesurer », sur sa tuile comme dans la ligne « À faire », si cette mesure a dépassé son rythme. Il en va de même après avoir déplacé ce relevé à une date plus ancienne que son rythme, et après avoir supprimé la période qui contient les dernières mesures d'un capteur ([12](12-sensors.md#supprimer-une-période)).
- **SCH-17** Une valeur périmée et hors limites garde l'état « hors limites » : la tuile reçoit les deux, et l'accueil compte toujours la mesure suivie parmi les « hors limites ». Une mesure suivie qui a des bornes et aucune mesure n'est comptée dans aucun état.

### Affichage
- **SCH-18** Le tableau de bord, rendu par le serveur (SSR), donne à chaque tuile le niveau de sa mesure suivie, et aucun à une tuile sans durée ; une tuile sans mesure avec un rythme reçoit « à mesurer ». Le nombre de requêtes reste le même avec 2 et 15 mesures suivies.
- **SCH-19** La page du graphe d'un type suivi, rendue par le serveur (SSR), affiche le niveau de la mesure suivie à côté du titre, y compris sur une période qui ne contient aucune mesure, et « à mesurer » pour un type suivi jamais mesuré qui a un rythme ; un type sans borne, avec une péremption et une dernière valeur antérieure à la période affichée, est « périmée » ; elle n'en affiche aucun pour un type sans durée ou qui n'est plus suivi.
- **SCH-20** Sur un vivarium archivé, ni le tableau de bord ni le graphe ne reçoivent de niveau, même pour une dernière valeur vieille d'un an ; après désarchivage, le niveau est de nouveau donné.
- **SCH-21** Sans tâche récurrente ni entrée prévue due ([15](15-routine.md)), l'accueil, rendu par le serveur (SSR), donne une ligne « À faire » par vivarium en service qui a une mesure suivie avec un niveau, avec ses types périmés puis ses types à mesurer, chaque groupe dans l'ordre des mesures suivies ; la page les affiche par leur libellé court ; un vivarium sans niveau n'a pas de ligne, un vivarium archivé non plus. Un vivarium dont une mesure suivie a un rythme et aucune mesure a une ligne, avec ce type parmi ceux à mesurer.
- **SCH-22** Sans tâche récurrente ni entrée prévue due, les lignes « À faire » placent d'abord les vivariums qui ont un type périmé, puis les autres, chaque groupe trié par nom. Sans aucun niveau sur aucun vivarium, la liste est vide.
- **SCH-23** Un membre voit dans sa liste « À faire » la ligne d'un vivarium partagé avec lui, avec les mêmes types que le propriétaire ; après son retrait, elle n'y est plus. La liste ne contient aucun vivarium d'un autre utilisateur dont il n'est pas membre.
- **SCH-24** Le nombre de requêtes de l'accueil est le même avec 1 et 10 vivariums, et avec 2 et 15 mesures suivies par vivarium.
- **SCH-25** Chaque ligne « À faire » qui ne contient que des paramètres ([15](15-routine.md)) porte le lien du tableau de bord de son vivarium avec `add=reading`.
- **SCH-32** L'accueil, rendu par le serveur (SSR), donne à chaque vivarium en service le nombre de ses mesures suivies périmées et à mesurer, égal au nombre de types de sa ligne « À faire » ; un vivarium sans niveau a zéro pour les deux, y compris quand toutes ses valeurs sont dans la cible.

### Assistants
- **SCH-26** `get_vivarium` renvoie pour chaque mesure suivie ses deux durées, son échéance et son niveau, le même que celui de sa tuile. Pour un utilisateur en `Europe/Paris`, une dernière valeur le 1er décembre à 18:00 UTC avec un rythme de 7 jours donne `dueAt` le 8 décembre à 18:00 UTC, soit 19:00 heure locale, dans les deux formes. `dueAt` est `null` sans rythme ou sans mesure ; sur un vivarium archivé, `dueAt` et `dueStatus` sont `null` et les durées sont renvoyées.
- **SCH-27** `list_vivariums` renvoie pour chaque vivarium en service `dueTypes` et `staleTypes`, les mêmes codes, dans le même ordre, que sa ligne « À faire », et deux listes vides pour un vivarium archivé ou sans niveau. Le nombre de requêtes de l'outil est le même avec 1 et 10 vivariums.
- **SCH-28** `set_target_range` avec seulement `measureEveryDays` change le rythme et laisse la péremption et les quatre bornes ; avec `staleAfterDays: null`, il efface la péremption ; avec seulement `alertMax`, il laisse les deux durées. Son résultat donne les durées, `dueAt` et `dueStatus` après la modification. Sans aucun des six champs, il est refusé avec le message « Indiquez au moins une borne ou une durée à modifier. ».
- **SCH-29** `set_target_range` refuse, avec un message dans la langue de l'utilisateur et sans rien modifier, une durée hors de 1 à 365 ou non entière, un rythme qui dépasserait la péremption enregistrée, une péremption inférieure au rythme enregistré, un type non suivi, un vivarium archivé et un membre (« Réservé au propriétaire du bac ») ; sur le vivarium d'un autre utilisateur, il renvoie « bac introuvable ». Un rythme supérieur à la péremption enregistrée est accepté quand le même appel efface la péremption (`staleAfterDays: null`).
- **SCH-30** La liste des outils décrit `set_target_range`, `get_vivarium` et `list_vivariums` en citant le rythme et la péremption, et les instructions du serveur MCP disent que `list_vivariums` indique ce qui est à mesurer.

### Langues
- **SCH-31** Chaque type de mesure du catalogue a un libellé court en `fr` et en `en`. Les libellés « à mesurer », « périmée », « périmées », « À faire », « Relevé » de ses lignes, « Plages et rythme », ceux du dialogue, sa notification d'enregistrement, la confirmation du retrait et le résumé des durées existent en `fr` et en `en` ; le résumé s'accorde au singulier (« tous les jours », « périmée après 1 jour » ; « every day », « stale after 1 day »). Le texte des cartes s'accorde aussi en nombre (« 1 périmée », « 2 périmées », « 3 à mesurer » ; « 1 stale », « 3 due »). L'écran de consentement décrit le droit `write` avec les plages cibles, le rythme et la péremption, et le refus de `set_target_range` sans champ existe en `fr` et en `en`.
