# 17 — Population

> La [refonte de l'interface](19-interface-redesign.md) a changé la page Population et celle d'un habitant. Cette page décrit ce qui est en place.

## Objectif
Savoir qui vit dans un bac, faune et flore, et combien : les **habitants** d'un bac et leur nombre, calculé à partir de ce que le journal ([13](13-log.md)) en dit (arrivées, naissances, morts, retraits) et recalé par les **comptages**. C'est la base des habitants prévus, de la conception d'un bac et du conseiller ([vision](../vision.md#vie-du-bac)).

## User stories
- En tant qu'utilisateur, je veux noter les habitants de mon bac, un banc de néons comme un pogona que j'appelle Rex, et voir combien il y en a.
- En tant qu'utilisateur, je veux noter une arrivée, une naissance, une mort ou un retrait en quelques secondes, et que le nombre suive tout seul.
- En tant qu'utilisateur, je veux compter mes poissons de temps en temps et voir l'écart avec ce que l'application attendait (naissances inaperçues, disparitions).
- En tant qu'utilisateur, je veux suivre une colonie de crevettes ou une touffe de mousse sans compter chaque individu.
- En tant qu'utilisateur, je veux retrouver les habitants qui ont quitté le bac, et ce qui leur est arrivé.
- En tant que membre d'un bac partagé, je veux tenir la population comme le propriétaire.
- En tant qu'utilisateur, je veux prévoir un comptage régulier dans la routine.
- En tant qu'utilisateur, je veux qu'un assistant puisse lire la population et noter ses mouvements.

## Règles métier

### Habitant ([CONTEXT](../CONTEXT.md#population), [ADR 0015](../adr/0015-population-calculee-depuis-le-journal.md))
- Un **habitant** (`Inhabitant`) appartient à un vivarium. C'est un groupe d'individus d'une même espèce : un banc de 12 néons, une touffe de mousse de Java, ou un seul individu qu'on nomme (« Rex »). Un individu est un groupe de 1 : il n'y a pas de notion distincte.
- Plusieurs habitants d'un bac peuvent avoir la même espèce : deux pogonas suivis chacun à part, ou deux groupes de néons arrivés à des moments différents.
- Sa **fiche** :
  - **espèce** (`species`) : nom courant, requis, texte libre de 1 à 100 caractères, espaces de début et de fin retirés, casse gardée ;
  - **nom scientifique** (`scientificName`) : facultatif, 1 à 150 caractères, mêmes règles ;
  - **nom** (`name`) : facultatif, 1 à 50 caractères, mêmes règles (« Rex », « Banc du bas ») ;
  - **faune ou flore** (`kind`, `fauna` ou `flora`) : requis, **fixé à la création** ;
  - **compté** (`counted`) : oui par défaut ; non pour un habitant dont on ne suit qu'une estimation (colonie de crevettes, guppys, plantes).
- Son **nom affiché** est son nom s'il en a un, son espèce sinon. Deux habitants d'un même vivarium, anciens compris, ne peuvent pas avoir le même nom affiché, sans tenir compte de la casse : le second est refusé avec le message « Un autre habitant de ce bac s'appelle déjà ainsi : donnez-lui un nom pour les distinguer », sur le champ nom.
- Un habitant n'a pas d'auteur : il appartient au bac, comme une tâche récurrente. Ses entrées ont le leur ([13](13-log.md#auteur)).
- Il n'y a ni sexe, ni date de naissance, ni photo de la fiche (ses entrées peuvent en avoir, [23](23-log-photos.md)), ni lien entre parents et descendants.

### Mouvements
Les mouvements sont des entrées du journal d'une catégorie unique, **habitants** (`inhabitants`). Chaque entrée désigne **un seul habitant** et porte un **mouvement** :

| Mouvement | fr / en | Effet sur le nombre | Nombre (`quantity`) |
|---|---|---|---|
| `arrival` | arrivée / arrival | + nombre | requis |
| `birth` | naissance / birth | + nombre | requis pour un habitant compté, facultatif sinon ; **faune seulement** |
| `death` | mort / death | − nombre | requis pour un habitant compté (1 par défaut), facultatif sinon |
| `removal` | retrait / removal | − nombre | facultatif (1 par défaut pour un habitant compté) ; sans nombre, il retire **tout** |
| `census` | comptage / count | remplace le nombre | requis, 0 compris |

- Le **nombre** est un entier de 1 à 99 999, de 0 à 99 999 pour un comptage.
- Une **naissance** sur un habitant de la flore est refusée, avec un message sur le champ mouvement, et n'y est pas proposée. Pour une plante, les boutures et les stolons se constatent par un comptage, et une bouture replantée ailleurs est une arrivée.
- La **cause** d'une mort ou d'un retrait (maladie, cédé à un ami) va dans le commentaire.
- Saisir dans une même entrée plusieurs habitants n'est pas possible : « 10 néons et 5 corydoras » sont deux entrées, au même instant si l'on veut.

### Nombre ([ADR 0015](../adr/0015-population-calculee-depuis-le-journal.md))
- Le **nombre** d'un habitant n'est jamais stocké : il se calcule à chaque lecture à partir de ses entrées, dans l'ordre de leur instant, puis de leur identifiant (UUIDv7 : l'ordre de création pour un même instant).
  - Un comptage **remplace** le nombre par le sien.
  - Une arrivée ou une naissance l'augmente de son nombre ; une mort ou un retrait le diminue du sien.
  - Une naissance ou une mort sans nombre (habitant non compté) ne change pas le nombre. Un retrait sans nombre, pour tout habitant, le ramène à 0 : « J'ai donné mes 12 néons ».
- Le nombre **après** une entrée est celui qui tient compte de cette entrée et de toutes celles qui la précèdent. Le nombre **actuel** est celui après la dernière entrée.
- **Jamais négatif** : une écriture (création, modification ou suppression d'une entrée) est refusée si, après elle, le nombre après l'une quelconque des entrées de l'habitant serait négatif. Le refus est sur le champ nombre : « Il n'y a que 5 individus à ce moment-là » quand l'entrée saisie retire plus qu'il n'y en a, « Le nombre deviendrait négatif le {date} » quand c'est une entrée suivante qui ne tient plus ; en notification pour une suppression. Ainsi une mort de 7 sur 5 néons est refusée, comme une mort antidatée avant leur arrivée, ou la suppression d'une arrivée suivie de morts.
- **Rien à retirer** : une mort, un retrait ou une naissance **sans nombre** ne peut pas suivre un nombre de 0. Le refus est sur le champ nombre : « Cet habitant n'a plus d'individus à ce moment-là » quand c'est l'entrée saisie, « L'entrée du {date} n'aurait plus d'individus » quand c'est une entrée suivante ; en notification pour une suppression. À 0, seuls une arrivée, une naissance avec un nombre ou un comptage ont un sens. Comme le nombre jamais négatif, la règle vaut pour toutes les entrées de l'habitant après l'écriture : supprimer l'arrivée qui précède une mort sans nombre, ou antidater un comptage de 0 avant elle, est refusé de même.
- **Première entrée** : la plus ancienne entrée d'un habitant a toujours un nombre, pour que son nombre soit connu dès le début. Une modification ou une suppression qui laisserait une première entrée sans nombre est refusée : « La plus ancienne entrée d'un habitant doit avoir un nombre », sur le champ nombre, en notification pour une suppression.
- **Habitant non compté** : son nombre est une estimation, affichée « ≈ 30 » ; ses mouvements sans nombre ne la changent pas, et chaque comptage la recale. Un comptage d'un habitant non compté est une estimation, pas un constat.
- **Écart d'un comptage** : pour un habitant compté, le comptage affiche l'écart entre son nombre et le nombre juste avant lui, avec son signe (« 10 · écart −2 », « 5 · écart +5 »). Pas d'écart sans entrée avant lui, quand il est nul, ni pour un habitant non compté.
- **Concurrence** : toute écriture d'une entrée d'un habitant, et le passage de sa fiche en compté, verrouillent la ligne de l'habitant dans la transaction, puis relisent ses entrées pour la vérification : deux morts simultanées ne peuvent pas passer chacune sur le même nombre. L'ordre des verrous est fixe, pour éviter un interblocage avec la routine : le bac (partagé), la tâche récurrente ou l'entrée prévue réalisée, l'habitant, puis l'entrée ([data-model](../data-model.md#inhabitants)).

### Habitant actuel et ancien habitant
- Un habitant est **actuel** quand son nombre actuel est supérieur à 0, estimation comprise. Il est un **ancien habitant** quand son nombre actuel est 0, ou qu'il n'a aucune entrée sans être **prévu** : un habitant sans entrée qu'une arrivée ou naissance prévue désigne est un habitant prévu, ni actuel ni ancien ([18](18-planned-inhabitants.md#habitant-prévu-context-adr-0016)).
- La **population** d'un vivarium est l'ensemble de ses habitants actuels.
- Un ancien habitant reste consultable avec ses entrées. Une nouvelle arrivée, une naissance ou un comptage non nul le fait revenir dans la population : c'est le même habitant.
- Son **départ** est l'instant de la première des entrées qui terminent sa liste avec un nombre de 0 après elles (« Parti le 3 décembre ») : une mort de 10 le 3 décembre puis un comptage de 0 le 10 décembre donnent un départ le 3 décembre. Sans entrée, il n'a pas de départ (« Aucune entrée »).

### Créer un habitant
- Un habitant se crée **avec sa première entrée**, ou avec son arrivée prévue ([18](18-planned-inhabitants.md#prévoir-un-nouvel-habitant)), dans une seule fenêtre, depuis la page Population : sa fiche, puis « **Comment est-il arrivé ?** » avec trois choix :
  - « **Arrivée** » (par défaut) : arrivée dans le bac, avec un nombre ;
  - « **Naissance** » : né dans le bac, des alevins suivis à part par exemple, avec un nombre ; faune seulement ;
  - « **Déjà présent** » : un comptage, pour des individus qui étaient là avant d'être notés, avec un nombre au moins égal à 1.
  
  Puis la date et l'heure (maintenant par défaut, mêmes règles que le journal) et un commentaire facultatif. Le nombre de cette première entrée est requis, même pour un habitant non compté.
- La transaction crée l'habitant et son entrée, avec l'utilisateur comme auteur de l'entrée. Si l'entrée est refusée, rien n'est créé.
- Le formulaire du journal ne crée jamais d'habitant : il choisit un habitant existant.

### Suggestions d'espèces
- Le champ espèce propose les espèces déjà saisies sur les habitants des vivariums que l'utilisateur voit (propriétaire ou membre, archivés compris), 100 au plus, de la plus récemment créée à la plus ancienne, sans doublon de casse (affichée avec la casse de l'habitant le plus récent), comme les suggestions de produits ([13](13-log.md#suggestions-de-produits)). Saisir une espèce absente reste possible.
- Choisir une suggestion préremplit le nom scientifique et « faune ou flore » de l'habitant le plus récent de cette espèce, tant que l'utilisateur ne les a pas modifiés.
- Les suggestions sont chargées à l'ouverture de la fenêtre « Nouvel habitant », par un rechargement partiel de cette seule prop ; un échec réseau laisse le champ libre, sans notification.
- Aucune base d'espèces extérieure n'est consultée : l'autocomplétion par un catalogue d'espèces est une feature à part de la [feuille de route](../vision.md#vie-du-bac).

### Modifier la fiche
- « Modifier la fiche » ouvre la fiche seule, préremplie. L'espèce, le nom scientifique, le nom et « compté » se modifient ; « faune ou flore » ne se modifie pas (le choix n'est pas proposé).
- Passer en **non compté** change seulement l'affichage du nombre (« ≈ »).
- Passer en **compté** est refusé si l'une de ses entrées est une naissance ou une mort sans nombre (« Des entrées n'ont pas de nombre : complétez-les avant de compter cet habitant »). Un retrait sans nombre, permis pour tout habitant, ne l'empêche pas. Le calcul du nombre est le même pour un habitant compté ou non : ce passage ne change aucun nombre.
- Notification « Fiche modifiée ».

### Supprimer un habitant
- Réservé au **propriétaire** ; masqué pour un membre, et refusé par la policy avec la notification « Réservé au propriétaire du bac » ([11](11-sharing.md)).
- Possible seulement pour un habitant **sans aucune entrée** et qu'**aucune tâche récurrente ni entrée prévue** ne désigne. Sinon, la suppression est refusée avec la notification « Supprimez d'abord ses entrées du journal » ou « Une tâche ou une entrée prévue désigne cet habitant ». La base le garantit aussi : les clés étrangères vers l'habitant empêchent sa suppression ([data-model](../data-model.md#inhabitants)).
- Un habitant créé par erreur se supprime donc en supprimant d'abord ses entrées, de la plus récente à la plus ancienne (la règle du nombre jamais négatif refuse l'ordre inverse). Un habitant qui a quitté le bac ne se supprime pas : c'est un ancien habitant.
- Confirmée par un `AlertDialog` qui rappelle le nom affiché ; suppression physique ; retour sur la page Population avec la notification « Habitant supprimé ».

### Qui peut faire quoi
- Propriétaire et membres consultent la population, créent un habitant, modifient sa fiche et créent, modifient et suppriment ses entrées, comme le journal ([11](11-sharing.md#ce-que-chacun-peut-faire)). L'action de la policy est celle des relevés.
- Seul le propriétaire supprime un habitant.
- Toute route passe par `VivariumPolicy` : 404 pour un utilisateur qui n'est ni propriétaire ni membre. Un habitant d'un autre vivarium que celui de l'URL répond 404.
- **Vivarium archivé** : population et pages des habitants consultables ; création, modification et suppression refusées avec la notification « bac archivé ». Une requête envoyée pendant l'archivage est refusée de même : sa transaction verrouille le bac en lecture et revérifie qu'il n'est pas archivé, comme un relevé ([06](06-measures.md#vivarium-archivé)).

### Page « Population » (`/vivariums/:id/population`)
- Section « Population » du vivarium, entre Activité et Réglages (dans la feuille « Plus » sur mobile), visible du propriétaire et des membres, et sur un vivarium archivé ([ui.md](../ui.md)). Page de données.
- En-tête : titre « Population », description « N habitants » (le nombre d'habitants actuels), action principale « **Nouvel habitant** » (bouton flottant sur mobile, au-dessus de la barre du bas), masquée sur un vivarium archivé.
- La section « **Prévu** », dans une colonne à droite sur desktop, en premier sur mobile : les tâches récurrentes en cours et les entrées prévues de la catégorie « habitants » du vivarium, avec ou sans habitant ([Prévu d'un habitant](#prévu-dun-habitant)). Masquée quand il n'y en a aucune : le registre prend alors toute la largeur.
- Le registre des habitants actuels, en deux groupes l'un sous l'autre : « **Faune** » puis « **Flore** », chacun par nom affiché, avec son nombre d'habitants actuels à côté du titre (rien s'il n'a que des habitants prévus). Un groupe vide n'est pas affiché. Chaque habitant est une ligne qui mène à sa page, tout entière lien ([ui.md](../ui.md#actions)) :
  - son nom affiché, puis, s'il a un nom, son espèce ;
  - son nom scientifique en italique, s'il en a un ;
  - « Depuis le {date} », la date locale de sa première entrée, courte (« 3 oct. », avec l'année si ce n'est pas l'année en cours), puis le dernier changement de son nombre ([19](19-interface-redesign.md#population-17-18)) ;
  - sur un écran large, la mini-courbe de son nombre ;
  - son nombre actuel, en grand (« 12 », « ≈ 30 »).
- Les colonnes ont les mêmes largeurs d'une ligne et d'un groupe à l'autre, et une place vide reste réservée. Sur mobile, les textes d'une ligne sont empilés à gauche du nombre, sans courbe.
- Puis la section « **Anciens habitants** », repliée par défaut, avec son nombre (« Anciens habitants (3) ») : chaque ancien habitant, du départ le plus récent au plus ancien, ceux sans entrée en dernier, avec « Parti le {date} » ou « Aucune entrée ».
- Sans habitant actuel, ancien ni prévu ([18](18-planned-inhabitants.md#page--population--vivariumsidpopulation)) : un état vide qui explique la population (un habitant par espèce ou par individu, son nombre suit le journal), avec « Nouvel habitant » (sauf archivé). Avec seulement des anciens habitants : « Aucun habitant pour l'instant », puis leur section, dépliée.
- Rien de la population n'apparaît sur le tableau de bord ni sur l'accueil.

### Page d'un habitant (`/vivariums/:id/population/:inhabitantId`)
- Page de données ; fil d'Ariane `Population › {nom affiché}`, lien « Population » sur mobile. Elle n'a pas d'entrée dans la navigation : on y vient par la page Population, où « Population » reste l'entrée active.
- En-tête : le nom affiché en titre ; en description, l'espèce (si le titre est un nom), le nom scientifique en italique, « Faune » ou « Flore », et « Non compté » le cas échéant. Action principale « **Nouvelle entrée** » (bouton flottant sur mobile, au-dessus de la barre du bas), qui ouvre la fenêtre d'entrée du journal sur la catégorie « habitants », avec cet habitant choisi et non modifiable. Menu `⋯` : « Modifier la fiche » et, pour le propriétaire, « Supprimer », proposé seulement quand l'habitant peut être supprimé. Action et menu masqués sur un vivarium archivé.
- Sous l'en-tête, le **nombre actuel** en grand, avec « individus · depuis le {date} », et la synthèse de ses entrées ([19](19-interface-redesign.md#page-dun-habitant-17-18)). Pour un ancien habitant, pas de nombre : « Ancien habitant · parti le {date} », ou « Ancien habitant · aucune entrée » s'il n'a plus d'entrée.
- La section « **Prévu** » : les tâches récurrentes en cours et les entrées prévues qui désignent cet habitant. Dans une colonne à droite sur desktop, avant l'évolution sur mobile. Masquée quand il n'y en a aucune.
- « **Évolution** », la courbe en escalier de son nombre ([19](19-interface-redesign.md#page-dun-habitant-17-18)).
- Puis ses **entrées** (« Entrées N », leur nombre total), de la plus récente à la plus ancienne, 50 par page, chacune avec : la date et l'heure, le mouvement et son nombre (« Arrivée · 12 », « Mort · 1 », « Retrait · tout », « Comptage · 10 · écart −2 »), le **nombre après** l'entrée, le commentaire, les photos jointes ([23](23-log-photos.md#affichage-sur-une-entrée)), l'auteur selon la règle du journal ([13](13-log.md#auteur)), l'icône de répétition si elle est liée à une tâche récurrente, et le menu `⋯` « Modifier » et « Supprimer » du journal (masqué sur un vivarium archivé). Une page au-delà de la dernière redirige vers la dernière.
- Les entrées s'y modifient et s'y suppriment avec les fenêtres du journal ; après enregistrement, retour sur la page de l'habitant (champ `from=inhabitant`), même page de la liste.

### Prévu d'un habitant
- La section « Prévu » des pages Population et d'un habitant reprend les lignes de la page « À faire » ([15](15-routine.md#lignes)) : le rond « Fait » selon les mêmes règles, le titre (« Arrivée · Néon bleu · 5 »), la date sous le titre (« Aujourd'hui », « Samedi 26 décembre », « Sans date ») avec le retard éventuel, le récapitulatif de la récurrence, le commentaire et les consignes coupés avec « Lire la suite », et menu `⋯` « Modifier » et « Supprimer » ou « Renoncer ».
- Ordre : par prochaine échéance (tâche) ou date (prévision), la plus proche d'abord, puis les prévisions sans date ; à égalité, par titre.
- « Fait », « Modifier », « Supprimer » et « Renoncer » ouvrent les mêmes fenêtres que sur la page « À faire ». Après enregistrement, retour sur la page d'où l'on vient (champ `from=population` ou `from=inhabitant`), qui affiche alors le nombre à jour.
- Sur un vivarium archivé, la section reste affichée, sans « Fait » ni menu.
- Le nombre de requêtes de la section ne dépend ni du nombre de tâches ni du nombre de prévisions.

### Ajouts à la feature 13
- **Catégorie** « habitants » (`inhabitants`, « Habitants » / « Inhabitants »), valable pour tous les types de vivarium, avec ses champs : **habitant**, requis ; **mouvement**, requis ; **nombre**, selon le tableau des mouvements ; commentaire facultatif. Son icône est celle de la page Population.
- Dans le formulaire d'une entrée (fenêtres « Ajouter » et « Nouvelle entrée », « Modifier ») :
  - le champ **habitant** est une liste : les habitants actuels du vivarium par nom affiché, puis un groupe « Anciens habitants », par départ le plus récent. Chaque option affiche le nom affiché et le nombre actuel (« Néon bleu · 12 », « Crevettes · ≈ 30 »). Sans aucun habitant, le formulaire n'affiche pas les champs, mais « Ce bac n'a pas encore d'habitant » avec le lien « Nouvel habitant » vers la page Population ;
  - le **mouvement** est un groupe de choix, sans valeur par défaut ; « Naissance » n'est pas proposé pour un habitant de la flore ;
  - le **nombre** est prérempli à 1 pour une mort ou un retrait d'un habitant compté, vide sinon. Pour un retrait, son aide dit que sans nombre tout le groupe est retiré ; pour une naissance ou une mort d'un habitant non compté, qu'il est facultatif. Pour un comptage, l'aide rappelle le nombre actuel (« Actuellement : 12 »).
- Dans le journal, une entrée « habitants » affiche, après son heure, le mouvement, le nom affiché de l'habitant, lien vers sa page, et son nombre (« Arrivée · Néon bleu · 12 », « Retrait · Crevettes · tout », « Comptage · Néon bleu · 10 · écart −2 »). Le filtre d'Activité propose la catégorie.
- **Changement de catégorie** : une entrée « habitants » ne change pas de catégorie, et une entrée d'une autre catégorie ne devient pas « habitants » : le choix de la catégorie n'est pas proposé à la modification d'une entrée « habitants », et « Habitants » n'est pas proposé à la modification d'une autre. Le serveur refuse les deux avec un message sur le champ.
- **Habitant fixe** : l'habitant d'une entrée ne change pas à la modification (le champ est affiché, non modifiable) ; une erreur d'habitant se corrige en supprimant l'entrée et en la saisissant de nouveau. Le mouvement, le nombre, la date et le commentaire se modifient, sous la règle du nombre jamais négatif.
- Le serveur refuse, avec un message sur le champ, un habitant d'un autre vivarium ou inexistant. Un habitant supprimé entre-temps donne le même refus, jamais une erreur serveur.
- Une entrée « habitants » créée depuis la page d'un habitant (`from=inhabitant`) revient sur cette page.
- La règle de la mise en service ([13](13-log.md#ajouts-à-la-feature-04)) compte ces entrées comme les autres.

### Ajouts à la feature 15
- Le **modèle** d'une tâche récurrente ou d'une entrée prévue peut avoir la catégorie « habitants », avec l'habitant, le mouvement et le nombre, **tous facultatifs**, comme les autres champs d'un modèle. L'habitant doit être un habitant du vivarium, actuel ou ancien, ou un habitant prévu pour une arrivée ou naissance prévue ([18](18-planned-inhabitants.md#habitant-prévu-context-adr-0016)) ; une naissance pour un habitant de la flore est refusée. Le nombre suit les bornes de son mouvement ; sans mouvement, un nombre est refusé.
- Ce qui manque se saisit à la réalisation, où toutes les règles de cette spec s'appliquent, nombre jamais négatif compris : réaliser « mort » sur un habitant à 0 est refusé.
- **Titre** : le mouvement, sinon « Habitants », suivi du nom affiché de l'habitant s'il y en a un, puis du nombre s'il y en a un (« Comptage · Crevettes », « Arrivée · Néon bleu · 5 », « Habitants »).
- **Présélection** du champ « Réalise » pour la catégorie « habitants » : la candidate dont l'habitant **et** le mouvement sont ceux saisis ; à défaut, s'il n'y a qu'une candidate dont l'habitant et le mouvement, pour ceux qu'elle a, sont ceux saisis (« Comptage » sans habitant pour un comptage des néons), celle-là ; sinon « Aucune ».
- « Fait » sur une tâche ou une prévision « habitants » ouvre la fenêtre d'entrée préremplie : si le modèle a un habitant, il est choisi et non modifiable, comme à la modification d'une entrée. À la création, le serveur refuse, avec un message sur le champ « Réalise », une entrée liée à une tâche ou réalisant une prévision dont le modèle désigne un autre habitant ; un modèle sans habitant accepte tout habitant. Une entrée déjà liée garde son lien si l'habitant de la tâche change ensuite, et se modifie sans ce contrôle.
- Une entrée prévue « habitants » peut changer de catégorie, comme toute entrée prévue : l'habitant, le mouvement et le nombre sont alors vidés. Exception, la prévision d'un habitant prévu, qui garde sa catégorie ([18](18-planned-inhabitants.md#modifier-la-prévision-dun-habitant-prévu)). La catégorie d'une tâche récurrente ne change toujours pas.
- L'**arrivée prévue d'un nouvel habitant** et l'**arrivée partielle** d'une arrivée prévue sont décrites par la [18](18-planned-inhabitants.md) : la fiche d'un habitant prévu existe dès la prévision, et une prévision ne désigne toujours qu'un habitant qui existe.

### Ajouts à la feature 16
- La catégorie « habitants » est du journal : ses entrées émettent les events du journal, sujet `log`.
- La fiche d'un habitant relève aussi du sujet `log` : `InhabitantCreated` (fiche et première entrée, un seul event), `InhabitantUpdated` et `InhabitantDeleted`, émis par `InhabitantService` après la validation de leur transaction. Un renoncement qui supprime la fiche d'un habitant prévu émet aussi `InhabitantDeleted`, depuis la routine ([18](18-planned-inhabitants.md#ajouts-à-la-feature-16)).
- Sur le tableau de bord, un graphe, la page « À faire » et l'agenda global, le signal `log` recharge aussi la liste des habitants du formulaire d'entrée, et le signal `routine` aussi depuis les habitants prévus ([18](18-planned-inhabitants.md#ajouts-à-la-feature-16)).
- Les pages Population et d'un habitant n'ouvrent pas de flux, comme le journal.

### Assistants ([08](08-mcp.md))
Mêmes validators, policy et services que l'interface. Un assistant ne supprime aucun habitant.

| Outil | Droit | Arguments | Résultat |
|---|---|---|---|
| `list_inhabitants` | `read` | `vivariumId`, `includeFormer` (facultatif, faux par défaut) | Les habitants actuels, puis les anciens si demandé : identifiant, nom affiché, espèce, nom scientifique, nom, `kind`, `counted`, nombre actuel, instant de la première entrée, `former` et instant du départ ; les espèces déjà saisies, comme les suggestions du formulaire |
| `create_inhabitant` | `write` | `vivariumId`, `species`, `scientificName`, `name`, `kind`, `counted` (facultatif, vrai par défaut), `movement` (`arrival`, `birth` ou `census`, facultatif, `arrival` par défaut), `quantity`, `occurredAt` (facultatif, défaut maintenant), `comment` | L'habitant créé et sa première entrée |
| `update_inhabitant` | `write` | `vivariumId`, `inhabitantId`, au moins un de `species`, `scientificName`, `name`, `counted` (`null` efface le nom scientifique ou le nom ; une chaîne vide ou faite d'espaces est refusée) | L'habitant modifié |

- `create_log_entry` accepte la catégorie `inhabitants` avec `inhabitantId`, `movement` et `quantity` ; `update_log_entry` accepte `movement` et `quantity`, jamais `inhabitantId`, et ne retire pas un nombre (pas de `quantity: null`). `list_log_entries` renvoie pour une entrée « habitants » l'identifiant et le nom affiché de l'habitant, le mouvement, le nombre, le nombre après l'entrée et l'écart d'un comptage.
- `create_recurring_task`, `update_recurring_task`, `create_planned_entry`, `update_planned_entry` acceptent `inhabitantId`, `movement` et `quantity` dans le modèle ; `list_recurring_tasks`, `list_planned_entries` et `list_agenda` les renvoient, avec le nom affiché de l'habitant.
- `kind` et `movement` sont des chaînes dans le schéma des outils, validées par l'application, pour un refus dans la langue de l'utilisateur.
- La description de `create_inhabitant` demande à l'assistant d'appeler `list_inhabitants` d'abord : pour ne pas créer un habitant qui existe déjà (une arrivée de plus dans un groupe existant passe par `create_log_entry`), et pour reprendre tel quel le nom d'une espèce déjà saisie.
- Un habitant introuvable (identifiant qui n'est pas un UUID, d'un autre vivarium, supprimé entre-temps) donne « habitant introuvable », dans `update_inhabitant`, `create_log_entry` et les outils de la routine.
- Les logs d'un appel ne contiennent ni l'espèce, ni le nom scientifique, ni le nom, ni le nombre, ni le commentaire.

### Ajouts à la feature 08
- Écran de consentement : la description du droit `read` cite la population, celle du droit `write` la création et la modification des habitants, et leurs mouvements. Profil : la description de la section « Applications connectées » cite la population.
- Les instructions du serveur MCP présentent la population : les habitants d'un bac, dont le nombre suit les entrées « habitants » du journal, et `create_inhabitant` pour un habitant nouveau.

### Ajouts à la feature 11
- La table « Ce que chacun peut faire » ajoute la population : consultation, création d'un habitant, modification de sa fiche, mouvements pour le propriétaire et les membres ; suppression d'un habitant pour le propriétaire seul.

### Ajouts à la feature 09
- La fenêtre « Nouvel habitant » et celle de la fiche gardent leur saisie après une erreur réseau, comme le relevé.
- Le chargement des suggestions d'espèces échoue sans notification, comme celui des suggestions de produits.

## Données
`inhabitants` (création, lecture, modification, suppression) ; `log_entries` (colonnes `inhabitant_id`, `movement`, `quantity`) ; `recurring_tasks` et `planned_entries` (mêmes colonnes dans le modèle) ([data-model](../data-model.md#inhabitants)) ; `vivariums` (lecture : `archived_at`, relu sous verrou partagé dans les transactions d'écriture) ; `vivarium_members` (vivariums visibles, pour les suggestions d'espèces).

## Routes et pages
| Méthode | Route | Action | Page |
|---|---|---|---|
| GET | `/vivariums/:id/population` | `inhabitants.index` | `inhabitants/index` (suggestions d'espèces par rechargement partiel) |
| POST | `/vivariums/:id/population` | `inhabitants.store` | — (fenêtre sur `inhabitants/index`) |
| GET | `/vivariums/:id/population/:inhabitantId` | `inhabitants.show` | `inhabitants/show` |
| PUT | `/vivariums/:id/population/:inhabitantId` | `inhabitants.update` | — |
| DELETE | `/vivariums/:id/population/:inhabitantId` | `inhabitants.destroy` | — |

`:inhabitantId` est contraint au format UUID ; un habitant qui n'appartient pas au vivarium de l'URL répond 404. Les pages qui ont le formulaire d'entrée du journal chargent à l'ouverture de la fenêtre les habitants du vivarium (identifiant, nom affiché, `kind`, `counted`, nombre actuel, ancien ou non), en une requête. `from=inhabitant` porte l'identifiant de l'habitant dans `inhabitant` et la page de la liste dans `page` ([19](19-interface-redesign.md#routes-et-pages)) ; après une suppression qui vide la page courante, retour sur la dernière page, comme le journal ([13](13-log.md)).

## Critères d'acceptation

### Habitant et création
- **POP-1** Créer l'habitant « Néon bleu » (*Paracheirodon innesi*, faune, compté) avec une arrivée de 12 crée la fiche et une entrée « habitants » `arrival` de 12, avec l'utilisateur comme auteur, dans la même transaction ; la page Population, rendue par le serveur (SSR), l'affiche sous « Faune » avec « 12 » et « Depuis le » la date de l'arrivée.
- **POP-2** Une espèce vide, faite d'espaces ou de 101 caractères, un nom de 51 caractères, un `kind` hors de la liste, et une première entrée sans nombre, avec un nombre de 0 (arrivée) ou de 100 000 sont refusés avec un message sur le champ, et rien n'est créé.
- **POP-3** « Déjà présent » avec 8 crée un comptage de 8 ; « Naissance » avec 20 crée une naissance de 20 ; « Naissance » pour un habitant de la flore est refusée.
- **POP-4** Un deuxième habitant « néon bleu » sans nom sur le même bac est refusé avec le message sur le nom ; avec le nom « Banc du bas », il est accepté. Le même nom affiché sur un autre bac est accepté.
- **POP-5** Un habitant non compté créé avec une arrivée de 30 s'affiche « ≈ 30 ».

### Nombre
- **POP-6** Arrivée de 12, mort de 2, naissance de 5, retrait de 3 : le nombre actuel est 12 ; la page de l'habitant affiche après chaque entrée 12, 10, 15 et 12.
- **POP-7** Un comptage de 10 sur un habitant à 12 remplace le nombre : 10, avec « écart −2 » ; une arrivée de 3 après lui donne 13. Un comptage de 13 sur 13 n'affiche pas d'écart, ni un comptage d'un habitant non compté.
- **POP-8** Sur 5 néons, une mort de 7 est refusée avec un message sur le nombre ; une mort datée avant leur arrivée est refusée ; supprimer l'arrivée alors qu'une mort la suit est refusé, et rien n'est modifié.
- **POP-9** Modifier la date d'une mort pour la placer avant l'arrivée, ou son nombre au-delà du nombre de ce moment, est refusé et l'entrée reste inchangée.
- **POP-10** Une mort de 12 sur 12 néons en fait un ancien habitant, avec « Parti le » la date de la mort, qui ne change pas après un comptage de 0 plus tard ; une nouvelle arrivée de 6 le ramène dans la population avec 6.
- **POP-11** Sur un habitant non compté à ≈ 30, une mort sans nombre laisse ≈ 30, un retrait sans nombre le ramène à 0 et en fait un ancien habitant ; à 0, une mort sans nombre est refusée. Avec arrivée de 30, retrait sans nombre puis arrivée de 10, la page de l'habitant affiche 30, 0 et 10 ; supprimer l'arrivée de 10 alors qu'une mort sans nombre la suit est refusé.
- **POP-12** Deux morts de 4 envoyées en même temps sur 5 néons : une seule est enregistrée, l'autre est refusée.
- **POP-13** Pour deux entrées au même instant, l'ordre de calcul est celui de leur création : un comptage de 10 puis une arrivée de 2 donnent 12.
- **POP-14** Supprimer ou modifier la première entrée d'un habitant non compté de sorte que sa plus ancienne entrée n'ait plus de nombre est refusé.

### Fiche et suppression
- **POP-15** Modifier l'espèce, le nom scientifique, le nom et « compté » d'un habitant est accepté ; un `kind` envoyé à la modification est refusé.
- **POP-16** Passer en compté un habitant non compté qui a une mort sans nombre est refusé avec le message ; avec seulement un retrait sans nombre, c'est accepté, et le commentaire de ce retrait se modifie ensuite sans nombre. Sur 12 néons comptés, un retrait sans nombre les ramène à 0 (« Retrait · tout »).
- **POP-17** Le propriétaire supprime un habitant sans entrée ni tâche ni prévision ; avec une entrée, ou désigné par une tâche récurrente ou une entrée prévue, la suppression est refusée avec la notification et rien n'est supprimé ; la base refuse aussi la suppression d'un habitant qu'une entrée, une tâche ou une prévision désigne. Après suppression de toutes ses entrées, l'habitant est un ancien habitant « Aucune entrée », supprimable.
- **POP-18** Un membre crée un habitant, modifie sa fiche, crée, modifie et supprime ses entrées ; sa suppression d'un habitant est refusée avec « Réservé au propriétaire du bac », et « Supprimer » n'est pas dans son menu.
- **POP-19** Supprimer le compte du propriétaire d'un vivarium qui a des habitants et des entrées « habitants » supprime le vivarium, ses habitants et leurs entrées.

### Pages
- **POP-20** La page Population liste la faune puis la flore, chacune avec son nombre d'habitants actuels, par nom affiché, avec « Depuis le » et le nombre, puis « Anciens habitants (N) » du départ le plus récent au plus ancien ; la description de l'en-tête compte les habitants actuels.
- **POP-21** Sans habitant, la page affiche l'état vide et « Nouvel habitant » ; avec seulement des anciens habitants, « Aucun habitant pour l'instant » et leur section dépliée.
- **POP-22** La page d'un habitant, rendue par le serveur (SSR), affiche le nombre actuel, le nombre total d'entrées et ses entrées de la plus récente à la plus ancienne, 50 par page, chacune avec le nombre après elle ; une page au-delà de la dernière redirige vers la dernière. Une entrée créée, modifiée ou supprimée depuis cette page (`from=inhabitant`) y revient.
- **POP-23** La barre latérale a « Population » entre Activité et Réglages, pour le propriétaire et un membre, et sur un vivarium archivé ; elle est active sur la page d'un habitant.
- **POP-24** Les suggestions d'espèces sont absentes du premier rendu et présentes après le rechargement partiel de leur prop ; elles contiennent les espèces des vivariums que l'utilisateur voit, archivés compris, sans doublon de casse, 100 au plus, et rien d'un vivarium qu'il ne voit pas ou a quitté ; chacune porte le nom scientifique et `kind` de l'habitant le plus récent de cette espèce.

### Journal et routine
- **POP-25** Une entrée « habitants » sans habitant ou sans mouvement est refusée ; avec un habitant d'un autre vivarium, ou supprimé pendant l'enregistrement, elle est refusée avec un message sur le champ, sans erreur serveur ; la base refuse aussi une entrée dont l'habitant est d'un autre vivarium, et un mouvement ou un nombre hors d'une entrée « habitants ».
- **POP-26** Une mort d'un habitant compté sans nombre est refusée ; une naissance d'un habitant compté sans nombre aussi ; un comptage sans nombre est refusé ; un nombre de 2,5 est refusé.
- **POP-27** Modifier une entrée « habitants » vers une autre catégorie, une autre entrée vers « habitants », ou l'habitant d'une entrée est refusé, et l'entrée reste inchangée.
- **POP-28** Activité affiche « Arrivée · Néon bleu · 12 » avec un lien vers la page de l'habitant, et le filtre `?category=inhabitants` ne renvoie que les entrées « habitants », sur tous les types de vivarium.
- **POP-29** Les données de la fenêtre contiennent les habitants du vivarium, actuels puis anciens, avec leur nombre ; le nombre de requêtes de l'agenda global est le même avec 1 et 10 vivariums, et avec 1 et 10 habitants par vivarium.
- **POP-30** Une tâche récurrente « comptage des crevettes, chaque mois » s'enregistre avec son habitant, s'affiche « Comptage · Crevettes », et « Fait » crée un comptage lié à la tâche ; une entrée prévue « arrivée de 5 néons » sur un habitant existant se réalise en une arrivée de 5. Un modèle avec un habitant d'un autre vivarium, ou une naissance pour la flore, est refusé, comme une entrée liée à la tâche des crevettes qui désigne les néons. Un comptage des néons présélectionne la seule tâche « Comptage » sans habitant.
- **POP-31** Le nombre de requêtes de la page Population est le même avec 1 et 10 habitants, et celui de la page d'un habitant avec 1 et 100 entrées.

### Accès
- **POP-32** Un utilisateur qui n'est ni propriétaire ni membre reçoit 404 sur toutes les routes de la population ; un habitant d'un autre vivarium désigné dans l'URL répond 404 et n'est ni modifié ni supprimé.
- **POP-33** Sur un vivarium archivé, la population et la page d'un habitant sont consultables sans « Nouvel habitant », « Nouvelle entrée » ni menu ; créer, modifier et supprimer un habitant ou une entrée sont refusés avec la notification « bac archivé ».

### Assistants
- **POP-34** `create_inhabitant` crée l'habitant et sa première entrée avec l'utilisateur de l'application connectée comme auteur ; `list_inhabitants` le renvoie avec son nombre, et les anciens seulement avec `includeFormer` ; un `kind` ou un `movement` inconnus, et une naissance pour la flore, sont refusés dans la langue de l'utilisateur.
- **POP-35** `create_log_entry` avec `inhabitants` crée un mouvement, et refuse une mort qui rendrait le nombre négatif ; `update_log_entry` refuse `inhabitantId` et `quantity: null`. `update_inhabitant` modifie la fiche, refuse `kind`, et efface le nom avec `name: null`.
- **POP-36** Une application connectée en lecture seule ne voit ni `create_inhabitant` ni `update_inhabitant` ; aucun outil ne supprime un habitant ; les trois outils renvoient « bac introuvable » pour un vivarium que l'utilisateur ne voit pas, fonctionnent pour un membre, et les outils d'écriture sont refusés sur un vivarium archivé ; un `inhabitantId` invalide ou d'un autre vivarium donne « habitant introuvable ».
- **POP-37** Les logs d'un appel d'outil de la population ne contiennent ni espèce, ni nom, ni nombre, ni commentaire. Les instructions du serveur MCP et l'écran de consentement citent la population, en `fr` et en `en` pour l'écran.

### Mise à jour en direct
- **POP-38** Créer un habitant, modifier sa fiche, le supprimer et enregistrer une entrée « habitants » diffusent chacun un seul signal `{ vivariumId, topic: "log" }` aux utilisateurs qui voient le bac, après la validation de la transaction, et rien pour une écriture refusée.

### Prévu
- **POP-40** Avec une entrée prévue « Arrivée · Néon bleu · 5 » le 20 décembre, une tâche « Comptage » sans habitant chaque mois et un changement d'eau prévu, la page Population, rendue par le serveur (SSR), affiche dans « Prévu » l'arrivée et le comptage, sans le changement d'eau ; la page de Néon bleu affiche l'arrivée seule, et celle des Corydoras n'a pas de section « Prévu ».
- **POP-41** « Fait » sur l'arrivée prévue depuis la page de Néon bleu crée l'arrivée, supprime la prévision et revient sur cette page avec le nombre augmenté de 5 ; depuis la page Population, le retour se fait sur la page Population. Sur un vivarium archivé, la section n'a ni « Fait » ni menu. Le nombre de requêtes de la page Population est le même avec 1 et 10 tâches ou prévisions.

### Langues
- **POP-39** Les libellés « Population », « Habitants », « Nouvel habitant », « Faune », « Flore », « Non compté », « Anciens habitants », « Ancien habitant », « Parti le », « Depuis le », « Aucune entrée », « Déjà présent », les cinq mouvements, « tout », « écart », « Actuellement », « Prévu », les messages de refus, confirmations et notifications existent en `fr` et en `en`, accordés au nombre (« 1 habitant », « 3 habitants »).
