# 15 — Routine et entrées prévues

> La présentation de la page « À faire », de l'agenda global, de l'accueil et du tableau de bord est celle de la [refonte de l'interface](19-interface-redesign.md).

## Objectif
Savoir ce qu'il y a à faire sur un bac, en plus des paramètres à mesurer ([14](14-measure-schedule.md)) : les **tâches récurrentes** de sa routine (« changer 15 L chaque dimanche », « entretenir la pompe le premier samedi du mois ») et les **entrées prévues**, à faire une fois, à une date ou un jour (« entretien supplémentaire de la pompe samedi prochain », « ajouter 6 néons »). Les deux se font en saisissant une entrée du journal ([13](13-log.md)), préremplie.

## User stories
- En tant qu'utilisateur, je veux décrire la routine de mon bac avec ses vrais rythmes (chaque dimanche, le premier samedi du mois, tous les 3 jours).
- En tant qu'utilisateur, je veux prévoir une action ponctuelle, avec ou sans date, après un événement exceptionnel.
- En tant qu'utilisateur, je veux voir sur une page ce qui est à faire sur mon bac, en retard, aujourd'hui ou à venir, paramètres compris.
- En tant qu'utilisateur, je veux noter qu'une tâche est faite en un geste, sans ressaisir ce que je fais à chaque fois.
- En tant qu'utilisateur, je veux qu'une entrée du journal que je saisis compte pour la tâche qu'elle réalise, sans dépendre de la façon dont j'en ai écrit le texte.
- En tant que membre d'un bac partagé, je veux voir et faire les tâches comme le propriétaire.
- En tant qu'utilisateur, je veux voir depuis l'accueil les bacs qui ont une tâche en retard ou pour aujourd'hui.
- En tant qu'utilisateur, je veux qu'un assistant sache ce qui est à faire, prévoie une action et note qu'une tâche est faite.

## Règles métier

### Tâche récurrente et entrée prévue ([CONTEXT](../CONTEXT.md#routine), [ADR 0013](../adr/0013-routine-lien-explicite-recurrence-structuree.md))
- Une **tâche récurrente** (`RecurringTask`) et une **entrée prévue** (`PlannedEntry`) appartiennent à un vivarium et décrivent une entrée du journal à venir : un **modèle** (une catégorie, les champs propres à la catégorie et un commentaire), et des **consignes** facultatives qui disent comment la faire.
- Une tâche récurrente a une **récurrence**. Elle ne se consomme pas : chaque **réalisation** crée une entrée du journal **liée** à la tâche, et l'échéance passe à la suivante.
- Une entrée prévue a une **date** facultative. Sa réalisation crée l'entrée du journal et **supprime** la prévision, sans lien : l'entrée ne garde pas trace d'avoir été prévue. Seule exception, l'**arrivée partielle** : une arrivée prévue avec un nombre, réalisée par une arrivée moins nombreuse, reste prévue pour la différence ([18](18-planned-inhabitants.md#arrivée-partielle)). Y **renoncer** la supprime sans rien créer, avec la fiche d'un habitant prévu qu'elle seule désignait ([18](18-planned-inhabitants.md#renoncer)).
- La **routine** d'un vivarium est l'ensemble de ses tâches récurrentes. Ce n'est pas une entité.
- Ni l'une ni l'autre n'a d'auteur : elles appartiennent au bac. L'entrée créée par une réalisation a pour auteur celui qui réalise.

### Modèle
- **Catégorie** : requise, parmi les catégories du journal valables pour le type du vivarium ([13](13-log.md#catégories)) : ni changement d'eau ni compensation d'évaporation sur un terrarium.
- **Champs** : ceux de la catégorie, avec les règles du journal (bornes, décimales, longueurs, espaces retirés, dose et unité ensemble, liste des unités), mais **tous facultatifs** : un changement d'eau prévu peut ne pas avoir de volume, un entretien pas de tâche, un ajout de produit pas de nom. Ce qui manque se saisit à la réalisation, où les règles du journal s'appliquent entières.
- **Commentaire** : facultatif, requis pour une note, comme dans le journal.
- **Champ étranger à la catégorie** : refusé avec un message sur le champ, comme dans le journal.
- **Consignes** (`instructions`) : texte libre facultatif, pour toutes les catégories, au plus 2 000 caractères, espaces de début et de fin retirés, vide = absentes, comme le commentaire. Elles disent comment faire la tâche (« Seringue réservée. Jours de changement d'eau : pur sur les racines, niveau baissé. ») et ne font **pas** partie du modèle : elles ne sont jamais copiées dans l'entrée du journal. Le **commentaire** du modèle est celui de l'entrée qu'il préremplit (« Dans le bac ») : court, il se garde tel quel à la réalisation.
- **Titre** : calculé, jamais saisi :
  - changement d'eau : « Changement d'eau », suivi du volume s'il y en a un (« Changement d'eau · 15 L ») ;
  - compensation d'évaporation : de même (« Compensation d'évaporation · 1,5 L ») ;
  - ajout de produit : le nom du produit, sinon « Ajout de produit », suivi de la dose s'il y en a une (« Easy-Life Profito · 5 mL ») ;
  - entretien : la tâche, sinon « Entretien » ;
  - taille : « Taille » ; note : « Note ».
  Le commentaire s'affiche sous le titre, comme dans le journal.
- La catégorie d'une **tâche récurrente** ne se change pas après sa création : ses entrées liées sont de sa catégorie. Celle d'une **entrée prévue** se change, sauf pour l'arrivée ou la naissance prévue d'un habitant prévu ([18](18-planned-inhabitants.md#modifier-la-prévision-dun-habitant-prévu)) : les champs que la nouvelle catégorie n'a pas sont vidés, comme à la modification d'une entrée du journal.

### Récurrence
Une tâche récurrente a l'une de ces formes :

| Forme | Réglages | Exemples |
|---|---|---|
| Tous les N jours (`day`) | N de 1 à 365 | « Tous les jours », « Tous les 3 jours » |
| Toutes les N semaines (`week`) | N de 1 à 52 ; un ou plusieurs jours de la semaine | « Chaque dimanche », « Chaque mardi et vendredi », « Toutes les 2 semaines, le samedi » |
| Tous les N mois, un jour du mois (`month`) | N de 1 à 12 ; jour de 1 à 31 | « Chaque mois, le 1er », « Tous les 2 mois, le 15 » |
| Tous les N mois, un rang de jour de semaine (`month`) | N de 1 à 12 ; rang premier, deuxième, troisième, quatrième ou dernier ; un jour de la semaine | « Chaque mois, le premier samedi », « Chaque mois, le dernier dimanche » |

- Pas d'heure, pas de récurrence annuelle.
- Une tâche récurrente a une **date de début** (« À partir du », requise, aujourd'hui par défaut) et une **date de fin** facultative (« Jusqu'au »), dates locales sans heure, la fin au plus tôt le jour du début.
- Les **dates de la récurrence** sont des dates locales, sans heure, entre la date de début et la date de fin comprises. Elles s'alignent sur la date de début : pour N > 1, elle choisit les jours, semaines ou mois retenus. Une tâche « toutes les 2 semaines, le samedi » qui commence le mercredi 16 décembre a ses samedis le 19 décembre, puis le 2 janvier, une semaine sur deux ; commencée le dimanche 20 décembre, son premier samedi est le 26 décembre, dans la semaine suivante, qui n'est pas retenue : le 2 janvier. La semaine commence le lundi.
- Une date de début ou de fin **nouvelle** (à la création, ou modifiée) est aujourd'hui ou plus tard dans le fuseau de l'utilisateur ; une date inchangée n'est pas revalidée. La date de fin, quand elle est renseignée, n'est jamais avant la date de début, et la période contient au moins une date de la récurrence : « chaque dimanche » du mercredi 9 au vendredi 11 est refusé, avec un message sur « Jusqu'au ».
- Une tâche est **terminée** quand sa date de fin est passée, ou qu'il ne reste aucune date de la récurrence entre son échéance et sa fin. Elle n'a plus d'échéance, ni de marque, ni de projection, même si sa dernière date a été manquée : une cure finie ne reste pas « en retard ». Elle reste dans la routine jusqu'à ce qu'on la supprime ; ses entrées liées ne changent pas. Repousser sa date de fin la remet en cours.
- Un jour du mois qui n'existe pas dans un mois retenu est ramené au dernier jour de ce mois : « le 31 » tombe le 28 ou le 29 février, le 30 avril.
- Le récapitulatif de la récurrence est écrit en toutes lettres, dans la langue de l'utilisateur, comme dans les exemples du tableau. Les jours de la semaine y sont dans l'ordre du lundi au dimanche.

### Échéance
- L'**échéance** d'une tâche récurrente est une date de la récurrence, calculée à chaque lecture, jamais stockée :
  - sans entrée liée, la première date de la récurrence à partir de la date de début, comprise ;
  - sinon, avec L la date locale de la **dernière entrée liée** (la plus récente par instant) : la date de la récurrence **la plus proche** de L, avant ou après, la plus ancienne des deux en cas d'égalité, est considérée comme faite ; l'échéance est la date suivante ;
  - avant la première date de la tâche, la date « avant » est celle qui aurait précédé le début, au même rythme. Elle sert seulement à choisir la plus proche, et n'est jamais une échéance : une tâche faite le jour de sa création, entre deux dates, ne saute pas sa première date si elle en est loin, et une tâche faite la veille de sa première date compte pour elle ;
  - une dernière entrée liée **antérieure à la date de début** ne compte pour aucune date : l'échéance est la première date à partir du début. Modifier la récurrence d'une tâche faite avant aujourd'hui, avec « À partir du » prérempli à aujourd'hui, ne saute donc pas la première nouvelle date ; faite aujourd'hui, l'entrée compte pour la plus proche, comme les autres, et ne saute la première nouvelle date que si elle en est plus proche que de la précédente ;
  - une échéance qui tomberait après la date de fin n'existe pas : la tâche est terminée ;
  - les dates d'une récurrence s'arrêtent au 31 décembre 9999, dernière date locale : une tâche dont aucune date ne tombe avant n'a pas d'échéance.
- Exemples, avec « le premier samedi du mois » et le samedi 6 mars :
  - faite le vendredi 5 mars (absent le 6) : le 6 mars est fait, l'échéance est le samedi 3 avril ;
  - faite le lundi 8 mars : le 6 mars est fait, en retard, l'échéance est le 3 avril ;
  - pas faite en mars ni en avril (dernière entrée liée le 6 février) : l'échéance reste le 6 mars, en retard, et une seule ligne l'affiche, pas une par mois manqué.
- Avec « chaque dimanche », une entrée liée un jeudi est plus proche du dimanche suivant : elle compte pour lui, et le dimanche précédent, s'il n'était pas fait, n'est plus dû. Liée un mercredi, elle compte pour le dimanche précédent.
- Une entrée liée aujourd'hui **compte pour l'échéance** quand aujourd'hui est à partir de la date de début et plus proche de l'échéance que de la date de la récurrence qui la précède (pour la première date, celle qui aurait précédé le début) : toujours pour une tâche due, et pour une tâche à venir passé le milieu de l'intervalle. Plus tôt, elle compterait pour la date précédente, déjà faite, et l'échéance ne bougerait pas : une action faite très en avance n'est pas une réalisation de l'échéance. Le serveur le calcule et l'envoie avec chaque tâche.
- Corriger la date, changer la catégorie, retirer le lien ou supprimer la dernière entrée liée change l'échéance : rien n'est figé au moment de la réalisation, comme pour les mesures ([14](14-measure-schedule.md)).
- L'échéance d'une **entrée prévue** est sa date. Une entrée prévue sans date n'a pas d'échéance.
- Les dates sont comparées dans le **fuseau de celui qui regarde** : la date locale de la dernière entrée liée et la date du jour. Sur un bac partagé entre deux fuseaux, deux utilisateurs peuvent voir, quelques heures par jour, une marque différente.

### Marque
- La **marque** d'une tâche récurrente ou d'une entrée prévue datée compare son échéance E à la date du jour T de celui qui regarde :
  - E après T : **à venir**, sans marque : sa date se lit sur la ligne ;
  - E égale à T : **aujourd'hui**, « Aujourd'hui » ;
  - E avant T : **en retard**, « En retard d'un jour », « En retard de N jours ».
- Une tâche ou une prévision **due** est aujourd'hui ou en retard. Seules les dues rejoignent la liste « À faire » de l'accueil et le bloc « À faire » du tableau de bord ; celles à venir sont dans l'agenda.
- Comme les marques des niveaux ([14](14-measure-schedule.md#tableau-de-bord-07)), elles n'emploient pas les couleurs d'état, réservées aux plages cibles ([ui.md](../ui.md#identité-visuelle)) : « En retard » est une étiquette grise jusqu'à 7 jours, pleine et sombre au-delà, les autres n'ont pas d'étiquette. Seul le retard est affiché, en court (« retard N j ») : la date du groupe ou de la ligne dit le reste.
- Les marques des paramètres (« à mesurer », « périmée ») ne changent pas.
- Un vivarium **archivé** n'a ni échéance ni marque : ses tâches et prévisions sont affichées sans effet, et retrouvent leurs échéances au désarchivage.

### Qui peut faire quoi
- Propriétaire et membres consultent, créent, modifient, réalisent et suppriment les tâches récurrentes, et prévoient, modifient, réalisent les entrées prévues ou y renoncent, comme pour le journal ([11](11-sharing.md#ce-que-chacun-peut-faire)). L'action de la policy est celle des relevés.
- Pas d'attribution d'une tâche à une personne.
- Toute route passe par `VivariumPolicy` : 404 pour un utilisateur qui n'est ni propriétaire ni membre. Une tâche ou une prévision d'un autre vivarium que celui de l'URL répond 404.
- **Vivarium archivé** : page consultable ; création, modification, réalisation, suppression et renoncement refusés avec la notification « bac archivé ». Une requête envoyée pendant l'archivage est refusée de même : sa transaction verrouille le bac en lecture et revérifie qu'il n'est pas archivé, comme un relevé ([06](06-measures.md#vivarium-archivé)).

### Page « À faire » (`/vivariums/:id/todo`)
- Section « À faire » du vivarium, **juste après le Tableau de bord**, visible du propriétaire et des membres, et sur un vivarium archivé ([ui.md](../ui.md)). Son entrée porte le nombre d'éléments dus ([19](19-interface-redesign.md#navigation-04-adr-0017)). Page de données.
- En-tête : titre « À faire », action principale « **Ajouter** », dont la fenêtre s'ouvre sur « Prévoir » ([13](13-log.md#fenêtre--ajouter-)), masquée sur un vivarium archivé.
- Trois **onglets**, vues de la même page, sous l'en-tête : « **Agenda** » (par défaut), « **Routine** » et « **Prévu** », ces deux derniers suivis de leur nombre d'éléments. L'onglet est dans l'URL (`?tab=routine`, `?tab=planned`) ; une valeur inconnue affiche l'agenda. Changer d'onglet est une visite Inertia qui garde la position dans l'historique du navigateur.

#### Lignes
- Les lignes sont groupées par date : « En retard », « Aujourd'hui » avec la date, puis un groupe par jour, sa date écrite une fois, dans la marge gauche à partir de 1024 px et au-dessus du groupe en dessous ([19](19-interface-redesign.md#lignes)).
- Une ligne de **tâche ou de prévision** affiche, sous son titre, le récapitulatif de sa récurrence (tâche), ou « Une fois » (prévision), ou « Prévu le 16 déc. » (prévision en retard), son commentaire, puis ses consignes, et « retard N j » si elle est en retard. Le commentaire et les consignes sont en texte secondaire, avec leurs retours à la ligne : entiers dans les onglets « Routine » et « Prévu », limités à deux lignes chacun dans l'agenda (ce qui est dû, jours et « Sans date ») et l'agenda global, où une ligne doit rester courte ; « Lire la suite » les déplie ([19](19-interface-redesign.md)). La ligne a, à gauche, un rond « **Fait** » (nom accessible « Fait : {titre} ») et, à droite, un menu `⋯` avec « Modifier » et « Supprimer » (tâche) ou « Renoncer » (prévision), confirmés par un `AlertDialog` qui rappelle le titre. Une prévision à venir peut être faite en avance. Une tâche récurrente n'a le rond « Fait » que lorsqu'une entrée liée aujourd'hui compterait pour son échéance ([Échéance](#échéance)) ; sinon, l'icône de sa catégorie prend sa place, et le journal reste le moyen de noter une action faite en dehors de cette période.
- Une ligne de **paramètre dû** affiche le libellé du paramètre et, en dessous, son état (« Mesure périmée », « À mesurer »), l'ancienneté de sa dernière mesure (« jamais mesuré » sinon) et, s'il est « à mesurer » et a une péremption, le temps qui reste avant qu'il soit périmé (« Périmée dans 5 jours », « Périmée demain », « Périmée aujourd'hui » le jour même avant l'instant de péremption). Son « **+** » (nom accessible « Relevé : {paramètre} ») ouvre la fenêtre « Ajouter » sur « Relevé » ([13](13-log.md#fenêtre--ajouter-)), sans quitter la page. Il n'y a pas de menu. Un paramètre périmé n'a pas de compte à rebours. Un paramètre dû plus tard aujourd'hui n'a pas encore d'état : la ligne affiche à sa place « À mesurer à partir de 19:00 », l'heure de son échéance dans le fuseau de l'utilisateur.
- Une ligne de **projection** est une occurrence future d'une tâche récurrente, après sa prochaine échéance. Elle affiche son titre, le récapitulatif et le commentaire en texte gris, avec l'icône de répétition, qui a pour nom accessible « reviendra, si la précédente est faite ». Elle n'a ni marque, ni rond, ni menu : seule la prochaine échéance d'une tâche se fait.

#### Onglet « Agenda »
- L'agenda a quatre sections ([19](19-interface-redesign.md#onglet--agenda-)), envoyées en une fois :
  1. **Ce qui est dû**, toujours affiché. D'abord les tâches et prévisions en retard, de la plus en retard à la moins en retard ; puis celles d'aujourd'hui, par titre ; puis les paramètres périmés, puis à mesurer, puis ceux dont l'échéance tombe plus tard aujourd'hui, chaque groupe dans l'ordre des mesures suivies ([14](14-measure-schedule.md)). Ces derniers n'ont pas encore de marque (la [14](14-measure-schedule.md) la donne à l'instant de l'échéance) ; sans cela, ils ne seraient sur aucune ligne avant cet instant, les jours de l'agenda commençant demain. Sans rien de dû : « Rien à faire aujourd'hui ».
  2. « **7 prochains jours** », de demain à J+7 : toutes les occurrences, projections comprises. S'il y a une projection, une légende « reviendra, si la précédente est faite » suit le titre.
  3. « **Plus tard** », après J+7 et sans limite : la prochaine date seulement de chaque chose. Une tâche récurrente y a sa première occurrence après J+7 et à partir de sa prochaine échéance, même si elle est en retard ou a des lignes dans la semaine ; aucune si elle se termine avant.
  4. « **Sans date** » : les prévisions sans date, de la plus récente à la plus ancienne.
- Dans « 7 prochains jours » et « Plus tard », seuls les jours qui ont au moins une ligne sont affichés, chacun avec sa date (« 10 demain », « 12 samedi » dans la semaine, « 26 déc. » ensuite, avec l'année à partir d'un an ; les lecteurs d'écran ont la date entière, « Samedi 12 décembre »). Un jour contient, dans cet ordre :
  1. les entrées prévues datées de ce jour, par titre ;
  2. les tâches récurrentes dont la prochaine échéance tombe ce jour, par titre ;
  3. les projections de ce jour, par titre ;
  4. les paramètres suivis dont l'échéance tombe ce jour et qui n'ont pas encore de niveau, sur une seule ligne en texte gris : l'icône du relevé (`TestTubeDiagonal`), le titre « À mesurer » et, en dessous, leurs libellés (« Température, pH »), dans l'ordre des mesures suivies, sans bouton. Seule leur prochaine échéance est montrée : la suivante dépend de la date de la prochaine mesure.
- Une tâche en retard figure une fois dans ce qui est dû, et ses projections commencent à la première date de sa récurrence après aujourd'hui.
- Les dates des jours et des projections, et les 7 prochains jours, sont dans le fuseau de celui qui regarde, comme les échéances.

#### Onglet « Routine »
- Toutes les tâches récurrentes en cours du vivarium, groupées par prochaine échéance, les retards d'abord, puis par titre ; celles qui n'ont pas d'échéance sont à la fin, sans date. Chacune a l'icône de sa catégorie, sans « Fait », qui reste dans l'agenda. Puis, sous l'intertitre « **Terminées** », les tâches terminées, de la plus récemment terminée à la plus ancienne, avec « Terminée le {date} », la dernière date de la récurrence avant sa fin ; leur menu garde « Modifier » (pour repousser la fin) et « Supprimer ». Chaque tâche a, en plus de la ligne habituelle, la date de la dernière entrée liée (« Dernière fois : samedi 7 novembre », « Dernière fois : jamais »). Une phrase sous les onglets rappelle qu'une tâche avance quand une entrée du journal la réalise.
- Sans tâche : « Aucune tâche récurrente », avec « Prévoir » (sauf archivé).

#### Onglet « Prévu »
- Toutes les entrées prévues du vivarium, groupées par date, les retards d'abord, puis « Sans date », de la plus récente à la plus ancienne.
- Sans prévision : « Aucune entrée prévue », avec « Prévoir » (sauf archivé).

#### États
- Sans rien de dû, à venir ni sans date, l'agenda affiche l'état vide « Rien de prévu », avec « Prévoir » (sauf archivé). Une tâche en cours, une prévision ou un paramètre qui a une échéance suffit pour qu'il ne soit pas vide.
- **Vivarium archivé** : l'agenda affiche seulement « Bac archivé : pas d'échéance » ; l'onglet « Routine » liste toutes les tâches, terminées comprises, par titre et sans date d'échéance, et l'onglet « Prévu » les prévisions, à leur date ; sans marque, ni rond, ni menu.

### Fenêtre « Prévoir »
- C'est le choix « Prévoir » de la fenêtre « Ajouter » d'un bac ([13](13-log.md#fenêtre--ajouter-)), sur lequel elle s'ouvre depuis la page « À faire » et ses états vides. « Modifier », dans le menu d'une ligne, ouvre le même formulaire dans sa propre fenêtre.
- Elle contient :
  - la **catégorie**, dans une liste déroulante, puis les champs de la catégorie et le commentaire, avec les suggestions de produits et de tâches du journal ([13](13-log.md#suggestions-de-produits)) ; le commentaire a pour aide « Repris dans l'entrée du journal » ;
  - les **consignes** (zone de texte de plusieurs lignes), avec l'aide « Affichées sur la tâche, jamais copiées dans le journal » ;
  - **« Quand »** : « **Une fois** » ou « **Régulièrement** », en segments en haut du formulaire, « Une fois » par défaut.
- « Une fois » : un champ **date** facultatif, vide = sans date. La date est aujourd'hui ou plus tard dans le fuseau de l'utilisateur.
- « Régulièrement » : « Tous les [N] [jours | semaines | mois] », N valant 1 par défaut, puis selon l'unité :
  - semaines : les sept jours, à cocher, au moins un, le jour d'aujourd'hui coché par défaut ;
  - mois : « le [jour] » (aujourd'hui par défaut) ou « le [premier | deuxième | troisième | quatrième | dernier] [jour de la semaine] » (le rang et le jour d'aujourd'hui par défaut).
  Puis « **À partir du** » (aujourd'hui par défaut) et « **Jusqu'au** » (facultatif, vide par défaut).
  Le récapitulatif s'affiche sous les réglages pendant la saisie, avec les dates s'il y a une fin (« Tous les jours, du 10 au 14 décembre »). La fenêtre n'annonce ni la prochaine date, ni le nombre de dates entre le début et la fin : la calculer dans la page recopierait la règle du serveur ([architecture](../architecture.md)) ; elle apparaît dans l'agenda après l'enregistrement.
- Les erreurs s'affichent sous le champ concerné.
- Après enregistrement : notification « Tâche ajoutée à la routine » ou « Entrée prévue », et retour sur la page qui a ouvert la fenêtre, « À faire » par défaut ([19](19-interface-redesign.md#routes-et-pages)).
- **Modifier** ouvre la même fenêtre, préremplie depuis les données de la page :
  - une tâche récurrente garde sa catégorie (le choix n'est pas proposé) et reste récurrente ; si l'on modifie sa récurrence alors que sa date de début est passée, le champ « À partir du » est prérempli avec aujourd'hui, et reste modifiable ;
  - une entrée prévue peut changer de catégorie, sauf celle d'un habitant prévu ([18](18-planned-inhabitants.md#modifier-la-prévision-dun-habitant-prévu)), et reste « une fois » ; sa date peut être vidée, ou déplacée à aujourd'hui ou plus tard. Une date **inchangée** n'est pas revalidée : une prévision en retard reste modifiable sans changer sa date.
  - « Une fois » et « Régulièrement » ne se convertissent pas l'un en l'autre : on crée l'autre et on supprime le premier.
- Notification « Tâche modifiée » ou « Entrée prévue modifiée ». Une tâche ou une prévision qui n'existe plus au moment d'enregistrer répond 404.

### Réaliser
- « Fait » ouvre la fenêtre d'entrée du journal titrée « Nouvelle entrée », sans choix de catégorie : la catégorie est celle du modèle. Ses champs et son commentaire sont **préremplis** depuis le modèle, la date et l'heure valent maintenant. Tout reste modifiable, sauf la catégorie, et les règles du journal s'appliquent entières : un changement d'eau prévu sans volume demande son volume.
- Les **consignes** de la tâche ou de la prévision s'affichent en haut de la fenêtre, entières, en lecture seule, sous l'intitulé « Consignes » : c'est le moment où l'on en a besoin. Elles ne sont ni un champ ni envoyées avec l'entrée. Sans consignes, rien n'est affiché. La fenêtre « Ajouter » du journal ne les affiche pas, même quand le champ « Réalise » désigne une tâche.
- Les suggestions de produits ne remplacent pas une dose ou une unité venues du modèle : elles comptent comme saisies.
- Le champ « Réalise » de la fenêtre est réglé sur la tâche ou la prévision de la ligne, sans présélection, et ne se change pas : l'entrée créée est **liée** à la tâche récurrente, ou réalise l'entrée prévue, même quand la présélection d'après la saisie n'aurait rien trouvé.
- Pour une entrée prévue, la transaction crée l'entrée et supprime la prévision (ou, pour une arrivée partielle, baisse son nombre : [18](18-planned-inhabitants.md#arrivée-partielle)), après l'avoir verrouillée, que la réalisation vienne de « Fait » ou du champ « Réalise » du journal : si elle n'existe plus (un autre l'a réalisée ou y a renoncé entre-temps), la requête est refusée avec le message « Cette entrée prévue n'existe plus » sur le champ « Réalise », et aucune entrée n'est créée.
- Après enregistrement : notification « Entrée ajoutée au journal » et retour sur la page qui a ouvert la fenêtre ([19](19-interface-redesign.md#routes-et-pages)).

### Rattacher une entrée du journal à une tâche ou une prévision
- Le formulaire d'une entrée du journal (fenêtres « Ajouter » et « Nouvelle entrée », « Modifier » une entrée) a un champ « **Réalise** » (« Completes ») quand la catégorie choisie a, sur ce vivarium, au moins une tâche récurrente ou, à la création, une entrée prévue. Il propose « Aucune », puis deux groupes : « Routine » (les tâches récurrentes de la catégorie en cours ; une tâche terminée n'y figure que si l'entrée modifiée lui est déjà liée) et « Prévu » (les entrées prévues de la catégorie, dues d'abord, puis par date, puis sans date), chaque option par son titre, suivi de la date pour une prévision datée. Il n'est pas affiché sinon.
- Choisir une **tâche récurrente** lie l'entrée à la tâche. Choisir une **entrée prévue** la réalise : l'entrée est créée et la prévision supprimée dans la même transaction (sauf [arrivée partielle](18-planned-inhabitants.md#arrivée-partielle)), comme par « Fait », et rien ne relie les deux ensuite. Si la prévision n'existe plus, la requête est refusée avec un message sur le champ, et aucune entrée n'est créée.
- **Présélection**, à la création seulement, sauf depuis « Fait », qui règle déjà le champ. Les candidates sont les tâches récurrentes en cours de la catégorie et ses entrées prévues **dues** (aujourd'hui ou en retard) ; une prévision à venir ou sans date est proposée mais jamais présélectionnée, sauf l'arrivée ou la naissance prévue d'un habitant prévu ([18](18-planned-inhabitants.md#journal)) :
  - entretien : la candidate dont la tâche est égale à la tâche saisie, sans tenir compte de la casse ; à défaut, s'il n'y a qu'une candidate et qu'elle n'a pas de tâche, celle-là ;
  - ajout de produit : la candidate dont le produit est égal au produit saisi, sans tenir compte de la casse ; à défaut, s'il n'y a qu'une candidate et qu'elle n'a pas de produit, celle-là ;
  - autres catégories : la candidate de la catégorie s'il n'y en a qu'une ;
  - plusieurs candidates qui conviennent, ou aucune : « Aucune ».
  Tant que l'utilisateur n'a pas touché au champ, la présélection suit la saisie ; dès qu'il l'a choisi, elle ne change plus. Le texte ne rattache jamais rien sans être affiché : la présélection est visible, indiquée sous le champ (« Présélectionnée d'après la saisie »), et se retire.
- À la **modification**, le champ ne propose que la routine, puisqu'une entrée prévue se réalise en créant une entrée : il montre le lien enregistré, sans présélection. Changer la catégorie de l'entrée remet le champ à « Aucune » ; l'utilisateur peut choisir une tâche de la nouvelle catégorie.
- Le serveur refuse, avec un message sur le champ, une tâche ou une prévision d'un autre vivarium, d'une autre catégorie que l'entrée, ou inexistante, et l'envoi des deux à la fois. La tâche récurrente est relue sous verrou partagé dans la transaction, après le verrou du bac : supprimée entre-temps, elle donne le même refus, jamais une erreur serveur.
- Dans le journal, une entrée liée affiche l'icône de répétition (`Repeat`) après son heure, avec le texte « Réalise une tâche de la routine » pour les lecteurs d'écran. Une entrée qui a réalisé une prévision n'a pas de marque : rien ne la distingue d'une autre.

### Accueil ([04](04-vivariums.md), [14](14-measure-schedule.md#accueil-04))
- La liste « À faire » a une ligne par vivarium en service qui a au moins **une tâche ou une prévision due, ou une mesure suivie avec un niveau**.
- Une ligne donne le **nombre d'éléments de chaque marque**, dans cet ordre et sans les zéros : « 3 en retard · 41 j » (avec le plus long retard, en jours), puis « 1 aujourd'hui · 1 périmée · 2 à mesurer ». Elle ne donne ni les titres ni les paramètres ([19](19-interface-redesign.md#accueil-04-14-15)).
- Les vivariums qui ont au moins un élément en retard ou une mesure suivie périmée viennent en premier ; à égalité, par nom.
- La ligne reste un seul lien :
  - si elle contient au moins une tâche ou une prévision, elle mène à la page « À faire » du vivarium et se termine par « **Voir** » ;
  - si elle ne contient que des paramètres, elle garde « Relevé » et mène au tableau de bord avec la fenêtre « Ajouter » ouverte (`?add=reading`), comme avant.
- La carte d'un vivarium en service ne donne aucun nombre d'éléments dus.
- Le titre de la liste « À faire » est suivi d'un lien « **Agenda** » vers l'agenda global.
- Le nombre de requêtes de l'accueil reste constant ([data-model](../data-model.md#requêtes-clés)).

### Agenda global (`/agenda`)
- Entrée « **Agenda** » du groupe global de la barre latérale, sous « Accueil » ([ui.md](../ui.md#ossature), [ADR 0009](../adr/0009-navigation-sidebar.md)). Sur mobile, elle est dans le menu `⋯` de l'accueil et dans la feuille « Plus » d'un bac. Hors d'un vivarium, l'entrée porte le total dû ([19](19-interface-redesign.md#navigation-04-adr-0017)). Page de données.
- Même contenu et mêmes règles que l'onglet Agenda d'un vivarium (ce qui est dû, 7 prochains jours, « Plus tard », « Sans date »), pour **tous les vivariums en service** que l'utilisateur voit, propriétaire ou membre. Les vivariums archivés n'y figurent pas. Pas de filtre par vivarium.
- Chaque ligne de tâche, de prévision, de projection ou de paramètre porte le nom de son vivarium, dans une colonne de droite avec sa mini-cuve (`VivariumMini`) à partir de 1024 px, sous les détails en dessous. Dans un jour, les lignes sont regroupées par vivarium, par nom, puis dans l'ordre de l'agenda d'un vivarium ; les paramètres à mesurer d'un vivarium y tiennent sur une ligne. Dans ce qui est dû, l'ordre reste celui des marques (les plus en retard d'abord), chaque ligne avec son vivarium.
- « Fait », « Relevé » et le menu `⋯` agissent sur le vivarium de la ligne, avec les mêmes fenêtres que sur sa page « À faire ». Après enregistrement, retour sur l'agenda global (champ `from=agenda`).
- **Pas d'action principale** : on prévoit depuis la page « À faire » d'un bac.
- Sans aucun vivarium en service : l'état vide de l'accueil (« Nouveau bac »). Sans rien de dû, à venir ni sans date : un état vide qui renvoie vers la page « À faire » d'un bac pour décrire sa routine.

### Tableau de bord
- Sur desktop, un bloc « **À faire** » reprend les éléments dus du vivarium, dans l'ordre et avec les gestes de la page « À faire », et un lien « Tout voir » vers elle. « Fait », « Renoncer » et « Prévoir » depuis ce bloc reviennent au tableau de bord (champ `from=dashboard`). Sans élément dû : « Rien à faire aujourd'hui » ; sur un vivarium archivé : « Bac archivé : pas d'échéance » ([19](19-interface-redesign.md#tableau-de-bord-07-10-14)).

### Assistants ([08](08-mcp.md))
Mêmes validators, policy et services que l'interface. Les dates d'échéance sont des dates locales `YYYY-MM-DD` dans le fuseau de l'utilisateur. Un assistant ne supprime rien : ni tâche récurrente, ni entrée prévue (pas de renoncement). Réaliser une entrée prévue la supprime, mais la remplace par l'entrée du journal : ce n'est pas une perte.

| Outil | Droit | Arguments | Résultat |
|---|---|---|---|
| `list_recurring_tasks` | `read` | `vivariumId` | Les tâches récurrentes : identifiant, catégorie (code et libellé), champs, commentaire, consignes, titre, récurrence (`frequency`, `interval`, `weekdays`, `monthDay`, `monthWeek`) et son récapitulatif, dates de début et de fin, `ended`, instant de la dernière entrée liée, échéance et marque (`upcoming`, `today`, `overdue`, `null` sur un vivarium archivé), nombre de jours de retard |
| `list_planned_entries` | `read` | `vivariumId` | Les entrées prévues : identifiant, catégorie, champs, commentaire, consignes, titre, date (ou `null`), marque et jours de retard |
| `create_recurring_task` | `write` | `vivariumId`, `category`, champs du modèle, `comment`, `instructions`, `recurrence`, `startsOn` (facultatif, aujourd'hui par défaut), `endsOn` (facultatif) | La tâche créée |
| `update_recurring_task` | `write` | `vivariumId`, `recurringTaskId`, au moins un champ du modèle, `comment`, `instructions`, `recurrence`, `startsOn` ou `endsOn` | La tâche modifiée |
| `create_planned_entry` | `write` | `vivariumId`, `category`, champs du modèle, `comment`, `instructions`, `dueOn` (facultatif) | L'entrée prévue créée |
| `update_planned_entry` | `write` | `vivariumId`, `plannedEntryId`, au moins un champ du modèle, `comment`, `instructions` ou `dueOn` | L'entrée prévue modifiée |
| `list_agenda` | `read` | `vivariumId` (facultatif : sans lui, l'agenda global, tous les vivariums en service), `from` et `to` (dates locales `YYYY-MM-DD` incluses, facultatives) | Jour par jour, comme l'onglet Agenda, chaque élément avec l'identifiant et le nom de son vivarium : les prévisions et les tâches à leur prochaine échéance, avec leurs consignes, les projections (`projected: true`, sans consignes) et les paramètres à mesurer ; d'abord, si `from` est aujourd'hui, ce qui est dû, dont les paramètres dus plus tard aujourd'hui (`status: null`, avec `dueAt`) |

- `update_recurring_task` et `update_planned_entry` suivent les règles de `update_log_entry` ([13](13-log.md#assistants-08)) : un argument fourni remplace, un argument absent laisse inchangé, rien ne se vide (ni champ, ni date) sauf le commentaire et les consignes, effacés par un `null` explicite (refusé pour le commentaire d'une note) ; un texte vide ou fait d'espaces reste refusé. La catégorie ne change pas (un argument `category` est accepté s'il est celui de la tâche ou de la prévision, refusé sinon), un argument étranger à la catégorie est refusé. `recurrence` se remplace en entier.
- `create_log_entry` accepte `recurringTaskId` ou `plannedEntryId`, pas les deux :
  - avec `recurringTaskId`, l'entrée est liée à la tâche, qui doit être du vivarium et de la catégorie envoyés ;
  - avec `plannedEntryId`, la catégorie doit être celle de la prévision, et l'entrée créée la remplace, ou en laisse le reste pour une [arrivée partielle](18-planned-inhabitants.md#arrivée-partielle) ;
  - aucun champ n'est prérempli : l'assistant envoie les champs de l'entrée, et les consignes ne sont pas copiées.
- `update_log_entry` accepte `recurringTaskId` pour lier une entrée, jamais pour retirer un lien.
- `frequency` et `monthWeek` sont validés par l'application, pas par le schéma de l'outil, pour que le refus soit dans la langue de l'utilisateur. `weekdays` est une liste de jours ISO (1 = lundi, 7 = dimanche).
- Période de `list_agenda` : `from` vaut aujourd'hui par défaut, `to` vaut `from` + 13 jours par défaut. Les jours listés vont de `from` à `to`, à partir de demain : aujourd'hui n'est pas un jour de la liste, ce qui est dû passe avant elle, comme dans l'interface.
- `list_agenda` refuse une période de plus de **92 jours**, bornes comprises (`to` − `from` ≤ 91), (un trimestre : une tâche quotidienne y fait au plus 92 lignes), une date `to` avant `from`, et une période qui commence avant aujourd'hui, le passé étant dans le journal (`list_log_entries`). Sur un vivarium archivé, il renvoie une liste vide.
- `list_vivariums` renvoie pour chaque vivarium `dueTasks` : ses tâches et prévisions dues, dans l'ordre de sa ligne « À faire » (`kind` `recurring` ou `planned`, identifiant, titre, échéance, jours de retard, 0 pour aujourd'hui). Liste vide pour un vivarium archivé. Le nombre de requêtes de l'outil reste constant.
- Une tâche ou une prévision introuvable (identifiant qui n'est pas un UUID, d'un autre vivarium, supprimée entre-temps) donne « tâche introuvable » ou « prévision introuvable », le même message dans les trois cas, comme « entrée introuvable » du journal ([13](13-log.md#assistants-08)) : dans `update_recurring_task`, `update_planned_entry`, `create_log_entry` et `update_log_entry`.
- Les logs d'un appel ne contiennent ni le commentaire, ni les consignes, ni le nom du produit, ni la tâche, ni le volume, ni la dose.

### Ajouts à la feature 08
- Écran de consentement : la description du droit `read` cite la routine et les entrées prévues, celle du droit `write` leur création et leur modification.
- Les instructions du serveur MCP présentent la routine et les entrées prévues, et disent qu'on réalise une tâche ou une prévision par `create_log_entry`. Les descriptions des outils d'écriture de la routine distinguent le commentaire, repris dans l'entrée, des consignes, jamais copiées.

### Ajouts à la feature 06
- `measures.storeReading` accepte `from` : le relevé ouvert par « Relevé » sur la page « À faire » ou l'agenda global revient sur cette page. Sans `from`, retour au tableau de bord.

### Ajouts à la feature 13
- Le formulaire d'une entrée a le champ « Réalise » ; `log_entries.store` et `log_entries.update` acceptent `recurringTaskId`, `log_entries.store` aussi `plannedEntryId`, et `from` pour revenir sur la page qui a ouvert la fenêtre.
- Changer la catégorie d'une entrée liée retire le lien, sauf si une tâche de la nouvelle catégorie est choisie.
- Une entrée liée affiche l'icône de répétition.

### Ajouts à la feature 14
- La liste « À faire » de l'accueil, ses lignes et leur tri suivent la section Accueil ci-dessus. `list_vivariums` ajoute `dueTasks`.

### Ajouts à la feature 09
- La fenêtre « Prévoir » garde sa saisie après une erreur réseau, comme le relevé et l'entrée du journal.

## Données
`recurring_tasks` et `planned_entries` (création, lecture, modification, suppression) ; `log_entries` (colonne `recurring_task_id`, lecture de la dernière entrée liée) ([data-model](../data-model.md#recurring_tasks)) ; `vivariums` (lecture : `kind`, `archived_at`, relu sous verrou partagé dans les transactions d'écriture) ; `tracked_measures` et `measures` (niveaux de la section « À faire », comme l'accueil).

## Routes et pages
| Méthode | Route | Action | Page |
|---|---|---|---|
| GET | `/agenda` | `agenda.index` | `agenda/index` |
| GET | `/vivariums/:id/todo` | `todo.index` | `todo/index` (`?tab=routine`, `?tab=planned` ; l'agenda par défaut) |
| POST | `/vivariums/:id/recurring-tasks` | `recurring_tasks.store` | — (fenêtre sur `todo/index`) |
| PUT | `/vivariums/:id/recurring-tasks/:taskId` | `recurring_tasks.update` | — |
| DELETE | `/vivariums/:id/recurring-tasks/:taskId` | `recurring_tasks.destroy` | — |
| POST | `/vivariums/:id/planned-entries` | `planned_entries.store` | — |
| PUT | `/vivariums/:id/planned-entries/:plannedEntryId` | `planned_entries.update` | — |
| DELETE | `/vivariums/:id/planned-entries/:plannedEntryId` | `planned_entries.destroy` | — |

`:taskId` et `:plannedEntryId` sont contraints au format UUID. Les routes d'écriture de la routine et des entrées prévues acceptent `from` ([19](19-interface-redesign.md#routes-et-pages)). Réaliser passe par `log_entries.store` ([13](13-log.md#routes-et-pages)). Les données des fenêtres (mesures suivies du relevé, catégories, unités, tâches récurrentes et entrées prévues du champ « Réalise ») sont chargées à leur ouverture, par un rechargement partiel de la page ([19](19-interface-redesign.md)). `agenda/index` charge celles d'un seul vivarium, désigné par `?vivarium=`.

## Critères d'acceptation

### Modèle et récurrence
- **RTN-1** Créer une tâche récurrente « changement d'eau de 15 L, chaque dimanche » l'enregistre avec sa récurrence et la date du jour comme date de début ; la page « À faire », rendue par le serveur (SSR), l'affiche avec le titre « Changement d'eau · 15 L » et le récapitulatif « Chaque dimanche ».
- **RTN-2** Un changement d'eau prévu sans volume, un entretien sans tâche et un ajout de produit sans nom sont acceptés, comme modèle de tâche récurrente et d'entrée prévue ; une note sans commentaire, un volume de 0, une dose sans unité et un champ étranger à la catégorie sont refusés avec un message sur le champ, et rien n'est créé.
- **RTN-3** Un changement d'eau ou une compensation d'évaporation sur un terrarium est refusé, pour une tâche comme pour une prévision.
- **RTN-4** Une récurrence hors de ses bornes (N de 0, de 366 jours, de 53 semaines, de 13 mois ; semaines sans aucun jour ; jour du mois 32 ; rang 5 ; jour du mois et rang ensemble) est refusée avec un message, et la base refuse aussi ces combinaisons (contraintes `CHECK`).
- **RTN-5** Le récapitulatif s'écrit en `fr` et en `en` pour chaque forme : « Tous les jours », « Tous les 3 jours », « Chaque mardi et vendredi », « Toutes les 2 semaines, le samedi », « Chaque mois, le 1er », « Tous les 2 mois, le 15 », « Chaque mois, le dernier dimanche ».
- **RTN-6** Modifier la catégorie d'une tâche récurrente est refusé ; modifier celle d'une entrée prévue vide les champs que la nouvelle catégorie n'a pas.
- **RTN-59** Une tâche récurrente et une entrée prévue s'enregistrent avec des consignes, sur toutes les catégories ; des consignes de plus de 2 000 caractères sont refusées avec un message sur le champ, et des consignes faites d'espaces sont enregistrées comme absentes.

### Échéance et marque
- **RTN-7** Sans entrée liée, l'échéance est la première date de la récurrence à partir de la date de début : une tâche « chaque dimanche » créée un dimanche est « Aujourd'hui », créée un lundi est à venir, dans 6 jours, sans « Fait » ce jour-là (une entrée compterait pour la veille).
- **RTN-8** « Le premier samedi du mois » avec le samedi 6 mars 2027 : une dernière entrée liée le vendredi 5 mars ou le lundi 8 mars donne l'échéance du samedi 3 avril ; une dernière entrée liée le 6 février donne, le 10 avril, l'échéance du 6 mars, « En retard de 35 jours », sur une seule ligne.
- **RTN-9** « Chaque dimanche » : une entrée liée un jeudi compte pour le dimanche qui suit, et l'échéance est le dimanche d'après ; une entrée liée un mercredi compte pour le dimanche qui précède, et l'échéance est le dimanche qui suit. « Tous les 2 jours » : une entrée liée un jour sans date de la récurrence, à égalité entre deux dates, compte pour la veille.
- **RTN-63** « Chaque mercredi et samedi » à partir du dimanche 20 décembre 2026 : une dernière entrée liée le dimanche 20, ou le lundi 21 (à égalité), compte pour le samedi 19, qui aurait précédé le début, et l'échéance est le mercredi 23 ; liée le mardi 22, elle compte pour le 23, et l'échéance est le samedi 26. « Toutes les 2 semaines, le samedi » à partir du mercredi 16 décembre 2026 : liée le 16, elle compte pour le 19 (3 jours) plutôt que pour le 5 (11 jours), et l'échéance est le 2 janvier. « Chaque mois, le 15 » à partir du 20 décembre 2026 : liée le 20, l'échéance est le 15 janvier.
- **RTN-10** « Chaque mois, le 31 » a ses dates le 28 février 2027, le 31 mars et le 30 avril. « Toutes les 2 semaines, le samedi » qui commence le mercredi 16 décembre 2026 a ses dates le 19 décembre et le 2 janvier ; commencée le dimanche 20 décembre, sa première date est le 2 janvier.
- **RTN-11** Une date de début ou de fin nouvelle dans le passé est refusée, une fin avant le début aussi, et la base refuse une fin avant le début (contrainte `CHECK`) ; « chaque dimanche » du mercredi 9 au vendredi 11 décembre 2026, sans aucune date, est refusé avec un message sur « Jusqu'au » ; modifier le modèle d'une tâche commencée il y a un mois, sans toucher à ses dates, est accepté.
- **RTN-51** « Tous les jours » du 10 au 14 décembre : le 14, l'échéance est le 14 ; le 15, sans entrée liée le 14, la tâche est terminée, sans marque ni ligne dans « À faire » ni projection, et l'onglet Routine la range sous « Terminées ».
- **RTN-52** Une tâche dont la seule date restante tombe après sa fin (« le 1er du mois » jusqu'au 20 décembre, faite le 1er décembre) est terminée ; repousser sa fin au 15 janvier lui redonne l'échéance du 1er janvier.
- **RTN-53** L'agenda ne projette aucune date après la fin d'une tâche.
- **RTN-54** « Chaque dimanche », dernière entrée liée le dimanche 29 novembre 2026 ; modifiée le mercredi 9 décembre en « chaque samedi » à partir du 9 décembre, son échéance est le samedi 12 décembre, à venir dans 3 jours.
- **RTN-55** « Le premier samedi du mois », faite le samedi 5 décembre 2026, échéance le samedi 2 janvier 2027 : sa ligne n'a pas « Fait » le 19 décembre (à égale distance, une entrée compterait pour le 5 décembre), elle l'a le 20 décembre ; une tâche qui commence le 15 décembre n'a pas « Fait » avant le 15.
- **RTN-12** Supprimer la dernière entrée liée, déplacer sa date ou retirer son lien ramène l'échéance à celle que donne l'entrée liée précédente, ou à la date de début.
- **RTN-13** « Tous les jours » : une dernière entrée liée stockée le samedi 6 mars 2027 à `23:30Z` donne, pour un utilisateur en `Europe/Paris`, l'échéance du lundi 8 mars (l'entrée est du dimanche) ; pour un utilisateur en `America/Toronto`, celle du dimanche 7 mars.
- **RTN-14** Une entrée prévue datée d'hier est « En retard d'un jour », d'aujourd'hui « Aujourd'hui », de demain à venir, sans marque ; sans date, elle n'a ni échéance ni marque.
- **RTN-15** Une entrée prévue ne peut être créée ni déplacée à une date passée ; une prévision en retard dont on ne modifie que le commentaire garde sa date.
- **RTN-58** Une tâche « chaque mois, le 1er » qui commence le 31 décembre 9999 n'a ni échéance ni marque, et sa page « À faire » répond.

### Réaliser et lier
- **RTN-16** « Fait » sur une tâche récurrente crée une entrée du journal de sa catégorie, préremplie depuis le modèle, liée à la tâche, avec l'utilisateur comme auteur, même quand deux tâches d'entretien sans tâche saisie laisseraient la présélection à « Aucune » ; l'échéance passe à la date suivante.
- **RTN-17** Réaliser une entrée prévue par « Fait » crée l'entrée et supprime cette prévision dans la même transaction, même quand une autre prévision de la catégorie conviendrait à la saisie ; une prévision supprimée entre-temps est refusée avec un message sur le champ « Réalise », et aucune entrée n'est créée.
- **RTN-18** Réaliser un changement d'eau prévu sans volume, sans en saisir un, est refusé par les règles du journal.
- **RTN-19** Une entrée du journal saisie avec `recurringTaskId` d'une tâche d'un autre vivarium, d'une autre catégorie, inexistante ou supprimée pendant l'enregistrement est refusée avec un message sur le champ, sans erreur serveur ; la base refuse aussi une entrée liée à une tâche d'une autre catégorie ou d'un autre vivarium.
- **RTN-20** Changer la catégorie d'une entrée liée retire son lien ; supprimer une tâche récurrente garde ses entrées, sans lien.
- **RTN-21** Une entrée « entretien » saisie sans lien, dont la tâche est exactement celle d'une tâche récurrente, ne fait pas avancer la tâche.
- **RTN-22** Les données de la fenêtre contiennent les tâches récurrentes et les entrées prévues du vivarium, et seulement les siennes, chaque prévision avec sa marque ; sur un vivarium archivé, aucune.
- **RTN-39** Une entrée du journal créée depuis Activité avec `plannedEntryId` crée l'entrée et supprime la prévision ; une prévision d'un autre vivarium, d'une autre catégorie ou supprimée entre-temps est refusée et rien n'est créé ; `recurringTaskId` et `plannedEntryId` ensemble sont refusés ; `plannedEntryId` à la modification d'une entrée est refusé.
- **RTN-23** Le journal affiche l'icône de répétition sur une entrée liée, et pas sur une autre.
- **RTN-60** La page « À faire » et l'agenda global, rendus par le serveur (SSR), reçoivent les consignes de chaque tâche et prévision, et aucune pour une projection ; l'entrée créée par « Fait » sur une tâche qui a des consignes a le commentaire envoyé, et aucune colonne de `log_entries` ne reçoit les consignes.

### Page « À faire »
- **RTN-24** L'onglet Agenda, rendu par le serveur (SSR), affiche d'abord les tâches et prévisions en retard, de la plus en retard, puis d'aujourd'hui, puis les paramètres périmés et à mesurer ; puis les jours qui ont une ligne, sous « 7 prochains jours » et « Plus tard ».
- **RTN-25** Sans tâche, sans prévision ni paramètre, l'agenda affiche l'état vide et « Prévoir » ; avec seulement des éléments à venir, si loin soient-ils, « Rien à faire aujourd'hui » puis les jours.
- **RTN-26** Sur un vivarium archivé, l'agenda n'affiche que « Bac archivé : pas d'échéance », et les onglets Routine et Prévu listent sans marque ni action ; créer, modifier, réaliser, supprimer une tâche et renoncer à une prévision sont refusés avec la notification « bac archivé », et rien n'est modifié.
- **RTN-40** « Chaque dimanche », faite le dimanche 6 décembre, prochaine échéance dimanche 13 décembre : l'agenda affiche le 13 la ligne de la tâche, sans « Fait » le mercredi 9, avec « Fait » le jeudi 10, et le dimanche 20, dans « Plus tard », une projection sans action. En retard depuis le 6 décembre, la tâche est dans ce qui est dû et ses projections commencent le 13.
- **RTN-43** Un paramètre suivi sans niveau apparaît sur la ligne « À mesurer » du jour de son échéance ; il n'apparaît plus dans les jours une fois « à mesurer », mais dans ce qui est dû, avec « Périmée dans N jours » s'il a une péremption. Dû plus tard aujourd'hui, il est déjà dans ce qui est dû, après les paramètres à mesurer, avec « À mesurer à partir de » et l'heure de son échéance.
- **RTN-56** Le champ « Réalise » ne propose pas une tâche terminée, sauf à la modification d'une entrée qui lui est liée, et ne la présélectionne jamais ; un entretien saisi avec une seule tâche d'entretien en cours, sans tâche, la présélectionne ; une tâche terminée affiche « Terminée le » sa dernière date.
- **RTN-44** L'onglet Routine liste toutes les tâches récurrentes avec la date de leur dernière entrée liée ou « Dernière fois : jamais » ; l'onglet Prévu liste les prévisions datées par date, puis celles sans date ; `?tab=` avec une valeur inconnue affiche l'agenda.
### Accès
- **RTN-27** Un membre crée, modifie, réalise et supprime une tâche récurrente, et prévoit une entrée et y renonce ; un utilisateur qui n'est ni propriétaire ni membre reçoit 404 sur chaque route, y compris la page.
- **RTN-28** Une tâche ou une prévision d'un autre vivarium que celui de l'URL répond 404 en modification et en suppression.

### Accueil
- **RTN-29** L'accueil, rendu par le serveur (SSR), donne une ligne « À faire » à un vivarium qui n'a qu'une tâche en retard, avec le nombre en retard et le retard en jours, sans son titre ; elle porte le lien de la page « À faire » du vivarium. Une ligne qui n'a que des paramètres garde le lien du tableau de bord avec `add=reading`.
- **RTN-30** Les vivariums qui ont un élément en retard ou un paramètre périmé viennent en premier ; un vivarium dont la seule tâche est à venir n'a pas de ligne ; un vivarium archivé non plus.
- **RTN-31** La ligne « À faire » d'un vivarium donne le nombre d'éléments en retard, d'aujourd'hui, périmés et à mesurer ; ce qui est à venir n'y compte pas.
- **RTN-32** Le nombre de requêtes de l'accueil est le même avec 1 et 10 vivariums, et avec 1 et 10 tâches et prévisions par vivarium.

### Agenda global et navigation
- **RTN-46** L'agenda global, rendu par le serveur (SSR), contient les tâches, prévisions, projections et paramètres des vivariums en service de l'utilisateur, dont ceux dont il est membre, chacun avec son vivarium ; aucun élément d'un vivarium archivé, ni d'un vivarium d'un autre utilisateur dont il n'est pas membre.
- **RTN-47** Dans un jour de l'agenda global, les lignes sont regroupées par vivarium, par nom ; les paramètres à mesurer d'un vivarium sont sur une ligne.
- **RTN-48** Modifier ou réaliser une tâche, ou faire un relevé depuis l'agenda global revient à l'agenda global ; un relevé depuis la page « À faire » revient à cette page, et sans `from` au tableau de bord.
- **RTN-50** Toute page connectée, rendue par le serveur (SSR), a dans sa barre latérale le groupe global (Accueil, Agenda), avec l'entrée active sur l'accueil et l'agenda, puis, dans un vivarium, ses cinq sections ; le sélecteur n'a pas d'entrée « Tous les bacs ».

### Assistants
- **RTN-33** `create_recurring_task` puis `list_recurring_tasks` renvoient la tâche avec sa récurrence, son récapitulatif, son échéance et sa marque ; `create_planned_entry` sans `dueOn` crée une prévision sans date.
- **RTN-34** `update_recurring_task` et `update_planned_entry` refusent un changement de catégorie, un texte vide, un argument étranger à la catégorie et l'absence d'argument autre que la catégorie ; `update_planned_entry` refuse une date passée.
- **RTN-35** `create_log_entry` avec `recurringTaskId` crée une entrée liée ; avec `plannedEntryId`, il crée l'entrée et supprime la prévision ; avec les deux, ou avec une catégorie différente de celle de la tâche ou de la prévision, il est refusé. `update_log_entry` avec `recurringTaskId` lie une entrée existante et garde le lien quand il est omis ; une tâche d'une autre catégorie est refusée, une tâche d'un autre vivarium ou un identifiant invalide donne « tâche introuvable ».
- **RTN-36** `list_vivariums` renvoie `dueTasks` dans l'ordre de la ligne « À faire », vide pour un vivarium archivé ; le nombre de requêtes de l'outil est le même avec 1 et 10 vivariums.
- **RTN-37** Aucun outil ne supprime une tâche récurrente ni ne renonce à une entrée prévue.
- **RTN-61** `create_recurring_task` et `create_planned_entry` avec `instructions` enregistrent les consignes ; `list_recurring_tasks`, `list_planned_entries` et `list_agenda` les renvoient, sauf sur une projection ; `create_log_entry` avec `recurringTaskId` ne les copie pas dans l'entrée.
- **RTN-62** `update_recurring_task` et `update_planned_entry` avec `comment: null` ou `instructions: null` effacent le commentaire ou les consignes et gardent le reste ; `comment: null` sur une note est refusé, et un `comment` ou des `instructions` vides ou faits d'espaces sont refusés, sans rien modifier.
- **RTN-57** Une application connectée en lecture seule ne voit pas `create_recurring_task`, `update_recurring_task`, `create_planned_entry` ni `update_planned_entry`. Les sept outils de la routine renvoient « bac introuvable » pour un vivarium que l'utilisateur ne voit pas ; les quatre outils d'écriture, et `create_log_entry` avec `recurringTaskId` ou `plannedEntryId`, sont refusés sur un vivarium archivé sans rien modifier ; un `recurringTaskId` ou `plannedEntryId` qui n'est pas un UUID, d'un autre vivarium ou supprimé donne « tâche introuvable » ou « prévision introuvable ».
- **RTN-45** `list_agenda` sans `vivariumId` renvoie l'agenda de tous les vivariums en service de l'utilisateur, chaque élément avec son vivarium, et aucun d'un vivarium archivé ; sans période, il renvoie ce qui est dû puis les jours de demain à aujourd'hui + 13, projections marquées `projected` ; une période de 93 jours, une période inversée ou qui commence hier est refusée dans la langue de l'utilisateur ; 92 jours sont acceptés, et une période qui finit le 31 décembre 9999 aussi. Un paramètre dû plus tard aujourd'hui est dans ce qui est dû, avec `status: null` et son `dueAt`.

### Langues
- **RTN-38** Les libellés « À faire », « Prévoir », « Prévu », « Routine », « Une fois », « Régulièrement », « Fait », « Renoncer », « Sans date », « Aujourd'hui », « Demain », « En retard de N jours », « Fait : {titre} », « Voir », « Réalise », « Agenda », « Accueil », « Choisir un bac », « reviendra, si la précédente est faite », « 7 prochains jours », « Plus tard », « Rien de prévu », « Périmée dans N jours », « Dernière fois », « Jamais », « À partir du », « Jusqu'au », « Terminées », « Terminée le {date} », « Consignes » et les aides du commentaire et des consignes, les rangs, les récapitulatifs, les confirmations et les notifications existent en `fr` et en `en`, accordés au nombre.
