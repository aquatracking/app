# 20 — Activité

## Objectif
Lire au même endroit ce qui a été mesuré et ce qui a été fait, jour par jour. La page « Activité » remplace les pages Historique ([06](06-measures.md), [12](12-sensors.md)) et Journal ([13](13-log.md)). Elle rend aussi les mesures de capteur lisibles, une ligne par jour au lieu d'une par mesure, et permet de noter un relevé.

C'est la première étape de la [refonte de l'interface](19-interface-redesign.md#étapes).

## User stories
- En tant qu'utilisateur, je veux voir le changement d'eau de samedi à côté des relevés qui l'entourent.
- En tant qu'utilisateur, je veux retrouver tous mes relevés de pH, ou tous mes changements d'eau.
- En tant qu'utilisateur, je veux aller directement à une date passée.
- En tant qu'utilisateur, je veux noter qu'un relevé est douteux (« lecture instable », « mesure tardive »), et le relire avec ses valeurs.
- En tant que propriétaire ou membre, je veux repérer le moment où une sonde s'est trompée et supprimer ses mesures fausses, sans parcourir des milliers de lignes.

## Règles métier

### Page « Activité » (`/vivariums/:id/activity`)
- Page de données ([ui.md](../ui.md)), pour le propriétaire et les membres, consultable sur un vivarium archivé. « Activité » (en : « Activity ») est la troisième section du vivarium, entre À faire et Population.
- Quatre **onglets**, vues de la même page, dans l'URL (`?tab=`) :

| Onglet | `?tab=` | Contenu |
|---|---|---|
| Tout / All | absent | Relevés et entrées du journal |
| Relevés / Readings | `readings` | Relevés |
| Journal / Log | `log` | Entrées du journal |
| Capteurs / Sensors | `devices` | Mesures de capteur, agrégées par jour |

- « Capteurs » n'est proposé que si le vivarium a au moins un capteur, désactivés compris. **Les mesures de capteur n'apparaissent dans aucun autre onglet.** Une valeur de `tab` inconnue, ou `devices` sans capteur, affiche « Tout ».
- Les éléments sont **regroupés par jour local**, dans le fuseau de celui qui regarde, du plus récent au plus ancien. En-tête : « Aujourd'hui, vendredi 18 décembre », « Hier, … », sinon le jour et la date, avec l'année si ce n'est pas l'année en cours.
- Dans un jour, par instant décroissant. Au même instant, le relevé d'abord, puis les entrées par identifiant décroissant.
- La page n'ouvre pas de flux de mise à jour en direct, comme les pages qu'elle remplace ([16](16-live-updates.md)).

### Filtres
- **Tout, Relevés, Journal** : une seule liste, « Tous les paramètres et catégories », en deux groupes, limitée à ce que l'onglet contient (« Tous les paramètres » dans Relevés, « Toutes les catégories » dans Journal) :
  - Paramètres (`?type=ph`) : les types ayant au moins une mesure manuelle, suivis ou non ;
  - Catégories (`?category=water_change`) : celles valables pour ce type de vivarium.
- Filtré sur un paramètre, seuls restent les relevés qui le contiennent ; sur une catégorie, seules ses entrées. La catégorie « Note » ne montre que les notes du journal, pas les [notes de relevé](#note-dun-relevé).
- **Capteurs** : deux listes, « Tous les capteurs » (`?device=`, par nom, désactivés compris) et « Tous les paramètres » (`?type=`, ceux mesurés par le capteur choisi, ou par un capteur), combinables. Chacune n'est affichée que si elle a au moins deux choix, ou si son filtre est dans l'URL. Changer de capteur retire le paramètre choisi.
- Changer de filtre revient au début de la liste. Changer d'onglet garde la date et retire les filtres que le nouvel onglet n'a pas ; aller à « Capteurs » ou en venir retire aussi le paramètre, qui peut ne pas avoir de mesure de l'autre source.
- Dans l'URL, un filtre que l'onglet n'a pas est ignoré ; si `type` et `category` sont tous deux présents dans « Tout », seul `type` compte. Une valeur inconnue, ou une catégorie non valable pour ce vivarium, donne une liste vide, et la liste déroulante affiche son choix « Tous… ». Les choix sont rendus par le serveur.
- Filtré sur un paramètre que l'onglet propose, le menu `⋯` de l'en-tête propose « **Voir le graphe** » ([07](07-charts.md)), y compris pour un type qui n'est plus suivi.

### Remonter le temps
- Une page montre **20 jours** ayant au moins un élément de l'onglet et du filtre. Un jour n'est jamais coupé.
- La page est désignée par son jour le plus récent, dans l'URL (`?date=2026-12-03`), et non par un numéro : une création ou une suppression ne décale pas les pages. Sans date, la liste part du jour le plus récent.
- « **Plus anciens** » mène au jour d'activité qui suit le dernier affiché. « **Plus récents** » mène aux 20 jours d'activité qui précèdent dans la liste le premier affiché ; s'il y en a 20 ou moins, au début de la liste, sans date. Chaque bouton n'est affiché que s'il mène quelque part.
- « **Aller au…** » (en : « Go to… ») : un champ date dans tous les onglets. La liste commence à ce jour ou, s'il n'a rien, au jour d'activité le plus proche **avant** lui. Les filtres sont gardés. Vider le champ revient au début. Une date tapée au clavier est prise à la validation (Entrée, ou en quittant le champ), une date choisie dans le calendrier l'est aussitôt.
- Une date postérieure au dernier jour d'activité donne le début de la liste. Une date antérieure au premier jour d'activité montre les 20 jours les plus anciens : la page n'est jamais vide à cause de sa date. Une date mal formée est ignorée.

### Relevé
- Icône, « Relevé », nombre de paramètres et heure, puis chaque valeur dans l'ordre du catalogue avec son paramètre et son unité, telle que saisie ([06](06-measures.md#historique)), et la note s'il y en a une, en entier.
- Une valeur à surveiller ou hors limites selon la plage **actuelle** a la couleur, l'icône et le libellé de son état ([10](10-target-ranges.md#activité-20)). Les autres n'ont pas de marque.
- **Filtré sur un paramètre, le relevé reste entier** : le paramètre filtré ressort, les autres valeurs sont grisées, à leur place habituelle. Une valeur grisée garde la marque de son état en couleur : un filtre ne cache pas un problème.
- Menu `⋯` : « Modifier » et « Supprimer le relevé », **y compris filtré**, puisque tout ce qui serait supprimé est affiché. Modifier et supprimer suivent la [06](06-measures.md#modifier-un-relevé).

### Entrée du journal
- Ce que montre la page Journal ([13](13-log.md), [15](15-routine.md), [17](17-population.md)) : icône, ce qui a été fait, catégorie, heure, champs propres, pourcentage d'un changement d'eau, commentaire en entier, auteur selon la règle de la 13, lien vers l'habitant et écart d'un comptage, tâche récurrente réalisée.
- Ses **photos** jointes : 4 vignettes au plus, puis « +N », ouvertes en plein écran sur cette page (`?photo=`) et chargées en une requête pour toute la page ([23](23-log-photos.md#affichage-sur-une-entrée)).
- Le lien d'une photo vers son entrée mène ici, onglet « Journal », au jour de l'entrée, sur son ancre `#entry-<id>`, et la met en évidence ([23](23-log-photos.md#plein-écran-depuis-photos)).
- Menu `⋯` : « Modifier » et « Supprimer », avec leurs règles actuelles.

### Mesures de capteur
- **Une ligne par jour, capteur et paramètre** : paramètre, nom du capteur, nombre de mesures, **minimum et maximum** (« 19,4 à 25,1 °C ») et **moyenne**, arrondie aux décimales du type comme sur le graphe. Dans un jour, par nom de capteur puis dans l'ordre du catalogue.
- L'état de la ligne est le pire de celui du minimum et de celui du maximum, selon la plage actuelle : « Min hors limites », « Max à surveiller », « Min et max hors limites ». Avec deux états différents, seul le pire est écrit. Si le minimum et le maximum sont égaux, une seule valeur est affichée, sans moyenne, et son état est écrit sans « Min » ni « Max ».
- La ligne se **déplie** et charge alors son détail :
  - 60 mesures ou moins : les mesures, de la plus récente à la plus ancienne ;
  - au-delà : une ligne par **heure** locale (minimum, maximum, nombre, état), de la plus récente à la plus ancienne, qui se déplie en ses mesures. Une heure répétée au changement d'heure donne deux lignes, distinguées par leur décalage (« 02:00 (UTC+1) », « 02:00 (UTC+2) »).
- Une mesure a son heure, sa valeur, son état et « Supprimer », confirmé, la seule action possible : elle ne se corrige pas ([12](12-sensors.md)). Après suppression, la journée reste dépliée s'il lui reste des mesures, et l'heure aussi ; passée à 60 mesures, la journée les montre directement.
- Une journée dépliée propose aussi :
  - « **Voir la courbe** » : le graphe du paramètre, sur la plus courte des plages « 24 h » à « Tout » qui contient tout ce jour ;
  - « **Supprimer une période…** » : la fenêtre de la page Capteurs ([12](12-sensors.md#supprimer-une-période)), ouverte sur place et préremplie avec le capteur, le paramètre et la journée, de sa première à sa dernière minute (00:00 à 23:59, sauf minuit sauté par un changement d'heure). Tout se modifie sauf le capteur. Limite acceptée : dans un fuseau où 23:59 est répété ce jour-là, la première occurrence est prise ([06](06-measures.md)), et l'heure répétée se supprime par une seconde période ou mesure par mesure. La fenêtre reste aussi sur la page Capteurs.

### Note d'un relevé ([ADR 0018](../adr/0018-note-de-releve-hors-du-journal.md))
- Le formulaire de relevé a un champ « **Note** », facultatif, après les valeurs, partout où il s'ouvre, à la création comme à la modification. Au plus 2 000 caractères, espaces de début et de fin retirés ; vide = pas de note.
- Une note ne remplace pas une valeur : un relevé avec une note et aucune valeur est refusé. Une remarque sans mesure est une entrée « Note » du journal.
- **Une seule note par relevé.** Elle n'est affichée que dans son relevé : ni dans l'onglet Journal, ni par `list_log_entries`. Une entrée « Note » du journal à la même minute reste indépendante.
- Modifier le relevé affiche sa note ; vider le champ la supprime. Changer sa date la déplace avec les mesures.
- **Relevés réunis** : quand un relevé, créé ou déplacé, rejoint une minute qui a déjà un relevé ([06](06-measures.md)), les deux notes sont mises bout à bout, celle du relevé déjà présent d'abord, séparées par un retour à la ligne. Deux notes identiques n'en font qu'une ; si un seul des deux relevés a une note, elle est gardée telle quelle. Ce que l'on change ou vide en déplaçant un relevé porte sur **sa** note, avant la réunion : jamais sur celle du relevé rejoint. Au-delà de 2 000 caractères, l'enregistrement est refusé avec un message sur la note, et rien n'est modifié.
- Supprimer le relevé supprime sa note ; la confirmation le dit (« 3 mesures et leur note »).
- Comme le relevé, une note n'a pas d'auteur. La note suit les droits, l'archivage et la transaction du relevé ; changer seulement la note émet `ReadingCorrected` ([16](16-live-updates.md)).

### Ajouter
- « **Ajouter** » est l'action principale de la page, dans tous les onglets, et remplace « Nouvelle entrée ». Absente d'un vivarium archivé.
- La fenêtre ([13](13-log.md#fenêtre--ajouter-)) s'ouvre sur « Relevé », ou sur « Entrée du journal » dans l'onglet Journal ou avec un filtre de catégorie, qui est alors choisie.
- Après une création depuis Activité, retour sur Activité, **au début de la liste**, avec l'onglet et le filtre s'ils laissent voir ce qui vient d'être créé, sinon sur « Tout » sans filtre. Un élément daté d'un jour ancien peut ne pas être sur cette page.
- Après une modification ou une suppression, retour avec le même onglet, le même filtre et la même date.
- Le **contexte de retour** (onglet, filtres, date) accompagne l'écriture dans un seul paramètre, `activity`, dont la présence dit qu'on vient de cette page. Le serveur le relit avec les règles de la page ; ce n'est jamais une URL. Les filtres ne sont **jamais** envoyés sous leur propre nom à une route d'écriture : `type`, `category` et `from` y sont aussi des champs, et dans Adonis la query string l'emporte sur le corps de la requête.
- Les écritures faites depuis une autre page gardent leur retour. Celles qui revenaient par défaut à l'historique ou au journal reviennent sur Activité.

### Listes vides
- Rien dans l'onglet : « Aucune activité », « Aucun relevé », « Aucune entrée » ou « Aucune mesure de capteur », avec une phrase d'explication et, sauf pour les capteurs et un vivarium archivé, « Ajouter ».
- Avec un filtre : « Rien avec ce filtre ».

### Vivarium archivé
- Tous les onglets restent consultables, sans « Ajouter », ni menu de ligne, ni suppression. « Voir le graphe » et « Voir la courbe » restent.

### Anciennes adresses
- `/vivariums/:id/measures` redirige vers `?tab=readings`, `/vivariums/:id/log` vers `?tab=log`, sans reprendre les filtres. L'accès y est vérifié comme sur Activité.

### Assistants ([08](08-mcp.md))
- `list_readings` renvoie la note de chaque relevé (`note`, `null` sans note). Sa pagination ne change pas : 20 relevés par page, avec seulement les mesures du type demandé.
- `create_reading` accepte `note`, facultatif ; un texte vide ou fait d'espaces vaut un argument absent.
- `update_reading` accepte `note` : fournie, elle remplace la note ; absente, elle la laisse inchangée ; `null` l'efface ; un texte vide ou fait d'espaces est refusé. `note` suffit comme seule modification.
- Les logs d'un appel ne contiennent pas la note. `list_log_entries` ne change pas.

## Hors périmètre
- Note visible sur un graphe : avec « Journal sur les graphes » ([vision](../vision.md#vie-du-bac)).
- Note sur une mesure de capteur ; recherche dans les notes et les commentaires.
- Couleurs, composants et navigation de la refonte : étapes 2 à 4. La page suit la disposition retenue avec les composants actuels.

## Données
`reading_notes` (nouvelle table, [data-model](../data-model.md#reading_notes)) ; `measures`, `log_entries`, `devices`, `tracked_measures` (lecture) ; `measures` (suppression de mesures de capteur, comme la 12).

## Routes et pages
| Méthode | Route | Action | Page |
|---|---|---|---|
| GET | `/vivariums/:id/activity` | `activity.index` | `activity/index` |
| GET | `/vivariums/:id/readings/:measuredAt/edit` | `measures.editReading` | — (fenêtre sur `activity/index`) |
| GET | `/vivariums/:id/measures` | `activity.readings` | redirection vers `activity.index` |
| GET | `/vivariums/:id/log` | `activity.log` | redirection vers `activity.index` |

- Le détail d'une journée de capteur et le nombre de mesures d'une période sont chargés par rechargement partiel d'`activity.index`, avec des paramètres distincts de ceux des filtres : une période sur tous les paramètres compte tous les paramètres, même si la page est filtrée. Une heure est désignée par son instant UTC.
- Les routes d'écriture de la 06, de la 12 et de la 13 ne changent pas d'adresse. `measures/index` et `log_entries/index` n'existent plus.
- Le nombre de requêtes de la page ne dépend ni du nombre de jours, ni du nombre d'éléments affichés.

## Critères d'acceptation

### Page et onglets
- **ACT-1** « Tout » réunit relevés et entrées du plus récent au plus ancien, groupés par jour local ; au même instant, le relevé vient avant l'entrée. « Relevés » et « Journal » ne montrent que les leurs.
- **ACT-2** Une mesure de capteur n'apparaît que dans « Capteurs ». L'onglet est proposé avec un capteur même désactivé, absent sans capteur ; `?tab=devices` sans capteur et un onglet inconnu affichent « Tout ».
- **ACT-3** Un relevé du 15 janvier à `23:30Z` est sous le 16 janvier pour un membre à Paris et sous le 15 pour un membre à Toronto.
- **ACT-4** La barre latérale a « Activité », sans Historique ni Journal, pour le propriétaire, un membre et sur un vivarium archivé.
- **ACT-5** Un utilisateur ni propriétaire ni membre reçoit 404 sur Activité et sur les deux anciennes adresses. Pour les autres, `/measures?type=ph` redirige vers l'onglet Relevés et `/log?category=note` vers l'onglet Journal, sans filtre.

### Filtres
- **ACT-6** `?type=ph` dans « Tout » ne renvoie que les relevés qui contiennent un pH, avec **toutes** leurs valeurs, et aucune entrée ; aussi pour un type qui n'est plus suivi.
- **ACT-7** `?category=water_change` ne renvoie que les changements d'eau. Une catégorie ou un type inconnu, ou `water_change` sur un terrarium, donne une liste vide.
- **ACT-8** La page rendue par le serveur (SSR) a l'onglet et les filtres de l'URL comme choix ; un filtre étranger à l'onglet est ignoré ; avec `type` et `category` dans « Tout », seul `type` compte.
- **ACT-9** Passer de « Tout » filtré sur un paramètre à « Capteurs », ou l'inverse, retire ce paramètre et garde la date. Dans « Capteurs », `device` et `type` se combinent ; les paramètres proposés sont ceux mesurés par le capteur choisi ; une liste d'un seul choix n'est pas affichée.

### Remonter le temps
- **ACT-10** Une page a 20 jours d'activité, et tous les éléments d'un jour sont sur la même page. Filtrée, elle compte les jours qui ont un élément du filtre.
- **ACT-11** Sur 45 jours d'activité, « Plus anciens » deux fois mène aux 5 derniers sans jour manquant ni répété, et « Plus récents » deux fois revient au début sans date. Un bouton qui ne mène nulle part est absent.
- **ACT-12** `?date=` sur un jour sans élément commence au jour d'activité précédent, avec le même filtre ; après le dernier jour, la liste part du début ; avant le premier, la page montre les 20 jours les plus anciens ; mal formée, elle est ignorée.

### Relevés et entrées
- **ACT-13** Chaque valeur a son état selon la plage actuelle, y compris une valeur qui n'est pas celle du filtre, et aucun pour un type sans borne ou qui n'est plus suivi.
- **ACT-14** Après modification ou suppression d'un relevé ou d'une entrée, retour avec le même onglet, le même filtre et la même date, même si ce jour n'a plus d'élément ; supprimer le seul élément du jour le plus ancien, page ouverte sur lui, montre les 20 jours les plus anciens.
- **ACT-15** Un relevé créé depuis `?type=ph` revient au début avec ce filtre s'il contient un pH, sur « Tout » sans filtre sinon ; une entrée créée depuis l'onglet Relevés revient sur « Tout ». Un entretien créé depuis `?category=water_change` est enregistré comme entretien et revient sur « Tout ». Une entrée créée depuis le tableau de bord ou un graphe revient sur cette page.
- **ACT-16** Sur un vivarium archivé, la page n'a ni « Ajouter », ni action d'écriture, et toute écriture reste refusée avec la notification « bac archivé », y compris envoyée pendant l'archivage.

### Capteurs
- **ACT-17** Une journée de capteur donne une ligne par capteur et paramètre, avec le minimum, le maximum, la moyenne et le nombre exacts ; deux capteurs du même paramètre donnent deux lignes.
- **ACT-18** Un minimum hors limites et un maximum à surveiller donnent « Min hors limites » ; les deux dans la cible, aucun état. Une seule mesure hors limites donne « Hors limites ».
- **ACT-19** Le détail est absent du premier rendu. Avec 60 mesures il renvoie les mesures, avec 61 des heures locales, puis les mesures d'une heure. Le jour du passage à l'heure d'hiver à Paris donne deux lignes « 02:00 ».
- **ACT-20** Un membre supprime une mesure de capteur depuis Activité et y revient avec les mêmes filtres ; un relevé, un autre capteur et un autre paramètre du même capteur à la même minute restent. L'identifiant d'une mesure manuelle ou d'un autre vivarium répond 404.
- **ACT-21** Supprimer une période depuis une journée supprime exactement les mesures annoncées et revient sur Activité, y compris quand la fenêtre porte sur un autre paramètre que le filtre de la page, ou sur tous ; depuis la page Capteurs, le retour ne change pas.

### Note d'un relevé
- **ACT-22** Un relevé avec une note enregistre les mesures et la note, sans créer d'entrée du journal ; la note est affichée dans « Tout » et « Relevés », jamais dans « Journal » ni sous la catégorie « Note ». Une note sans valeur, ou de 2 001 caractères, est refusée et rien n'est créé.
- **ACT-23** Modifier un relevé change sa note, la vide ou la déplace avec sa date ; un échec sur une mesure laisse la note inchangée.
- **ACT-24** Deux relevés réunis à la même minute, par création ou par déplacement, ont leurs deux notes dans l'ordre prévu ; identiques, une seule ; vider la note du relevé déplacé laisse celle du relevé rejoint. Deux créations simultanées à la même minute, de types différents, gardent les deux notes. Au-delà de 2 000 caractères, tout est refusé.
- **ACT-25** Supprimer un relevé supprime sa note et laisse une entrée « Note » de la même minute. Supprimer le compte du propriétaire supprime les notes de ses vivariums.
- **ACT-26** Créer, modifier et supprimer une note sont refusés sur un vivarium archivé, y compris pour une requête envoyée pendant l'archivage. Modifier seulement la note émet un seul `ReadingCorrected`.

### Assistants et langues
- **ACT-27** `create_reading` avec `note` l'enregistre et `list_readings` la renvoie ; `update_reading` la remplace, la garde si l'argument est absent, l'efface avec `null` et refuse un texte vide. Les logs ne la contiennent pas.
- **ACT-28** Pour un utilisateur `en`, la page affiche « Activity », « All », « Readings », « Log » et « Sensors », une entrée « Water change », et un refus est dans sa langue.

### Vérifiés à la main
Dépliage d'une journée, « Voir la courbe », valeurs grisées et leur contraste, « Aller au… » au clavier et sur téléphone, choix proposé par « Ajouter » selon l'onglet et le filtre, création dans une autre catégorie que celle du filtre, thèmes clair et sombre.

### Critères remplacés
La PR de la feature modifie ces critères et les passages correspondants :

| Critères | Devient |
|---|---|
| MEA-8, 9, 32 | ACT-1, 6, 8, 10 |
| MEA-26 | ACT-14 |
| MEA-28 | Retiré : « Modifier » et « Supprimer » restent dans le menu d'un relevé filtré, dont un clic sur une valeur n'ouvre plus le formulaire |
| LOG-11, 13, 14 | ACT-1, 7, 8, 10, 12 et [Listes vides](#listes-vides) |
| LOG-22, 24, 31, 38 | ACT-14, 15, 16, 28 |
| LOG-30 | « Ajouter » sur Activité au lieu de « Nouvelle entrée » |
| LOG-27 ; POP-28 ; RTN-39 | Inchangés, sur la page Activité |
| SNS-17 | ACT-2 et 9 pour la page ; `list_readings` et la date du dernier relevé sans mesures de capteur restent dans SNS-17 |
| SNS-21, 22 | ACT-17, 20 |
| TGT-19 | ACT-13 |
| MCP-17, LOG-32 | `list_readings` (20 relevés) et `list_log_entries` (20 jours) gardent leurs pages, qui ne sont plus décrites « comme » celles de l'interface |
| POP-23 | « Population » juste après Activité |

Autres passages à mettre à jour : [03](03-admin.md) (données supprimées avec un compte), [04](04-vivariums.md) (barre latérale, bac archivé), [06](06-measures.md) (formulaire, historique, retours), [07](07-charts.md) (accès au graphe), [08](08-mcp.md) (arguments des outils, « ne retire rien »), [10](10-target-ranges.md), [11](11-sharing.md) (droits, SHR-1, SHR-15), [12](12-sensors.md) et [13](13-log.md) (pages remplacées, retours), [14](14-measure-schedule.md), [16](16-live-updates.md) (pages sans flux) et [17](17-population.md) (barre latérale, lien d'une entrée) ; [architecture](../architecture.md) (contrôleurs) ; requêtes clés de [data-model](../data-model.md) ; Capteur, Historique et Activité du [glossaire](../CONTEXT.md).
