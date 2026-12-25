# 18 — Habitants prévus

> La [refonte de l'interface](19-interface-redesign.md) change la présentation des habitants prévus. Cette page décrit ce qui est en place tant que l'étape concernée n'est pas livrée.

## Objectif
Prévoir l'arrivée, ou la naissance, d'un habitant qui n'est pas encore dans le bac : son espèce, un nombre, une date si on la connaît. Sa fiche et sa page existent dès la prévision ([ADR 0016](../adr/0016-habitant-prevu-fiche-des-la-prevision.md)). Son arrivée se note comme une entrée prévue qu'on réalise ([15](15-routine.md)). Une arrivée moins nombreuse que prévu laisse le reste prévu : cette règle de l'**arrivée partielle** vaut aussi pour un habitant déjà présent. C'est une étape vers la conception d'un bac ([vision](../vision.md#vie-du-bac)).

## User stories
- En tant qu'utilisateur, je veux noter que j'attends 10 néons pour samedi, sans qu'ils comptent dans la population tant qu'ils ne sont pas arrivés.
- En tant qu'utilisateur, je veux prévoir une naissance : une femelle gravide, des alevins attendus.
- En tant qu'utilisateur, je veux noter l'arrivée prévue en un geste, et que les 4 néons qui manquent à la livraison restent prévus.
- En tant qu'utilisateur, je veux renoncer à un habitant que je n'aurai finalement pas, sans qu'il en reste de trace.
- En tant que membre d'un bac partagé, je veux prévoir des habitants comme le propriétaire.
- En tant qu'utilisateur, je veux qu'un assistant puisse prévoir un habitant et me dire lesquels sont attendus.

## Règles métier

### Habitant prévu ([CONTEXT](../CONTEXT.md#population), [ADR 0016](../adr/0016-habitant-prevu-fiche-des-la-prevision.md))
- Un habitant est **prévu** quand il n'a **aucune entrée** du journal et qu'au moins une **arrivée ou naissance prévue** (entrée prévue « habitants » de mouvement `arrival` ou `birth`) le désigne. Cet état est calculé à chaque lecture, comme le nombre ; rien n'est stocké.
- Un habitant prévu n'est ni **actuel** ni **ancien** : il n'est pas dans la population, ni dans le compte « N habitants », ni dans les anciens habitants. Sa première entrée du journal le rend actuel.
- Les définitions de la [17](17-population.md#habitant-actuel-et-ancien-habitant) deviennent : actuel si son nombre actuel est supérieur à 0 ; ancien habitant si son nombre actuel est 0, ou s'il n'a aucune entrée **sans être prévu** ; prévu sinon.
- Sa **fiche** est celle de tout habitant ([17](17-population.md#habitant-context-adr-0015)). Son nom affiché compte dans l'unicité du bac dès la prévision : un deuxième « Néon bleu » sans nom est refusé, même si le premier est seulement prévu. Ses espèces comptent dans les suggestions d'espèces.
- **Ce qui le désigne** : avant sa première entrée, seules des arrivées ou naissances prévues désignent un habitant prévu. Une tâche récurrente, ou une entrée prévue d'un autre mouvement ou sans mouvement, qui choisit un habitant prévu est refusée, avec le message « Cet habitant n'est pas encore arrivé : seule son arrivée ou sa naissance se prévoit » sur le champ habitant. Le contrôle a lieu quand l'habitant est choisi ou changé, à la création ou à la modification.
- Un habitant actuel ou ancien dont toutes les entrées sont supprimées alors qu'une arrivée ou naissance prévue le désigne devient prévu, par le même calcul. D'autres tâches ou prévisions peuvent alors encore le désigner : elles restent, et sa fiche n'est pas supprimée par un renoncement tant qu'elles existent ([Renoncer](#renoncer)).

### Prévoir un nouvel habitant
- La fenêtre « **Nouvel habitant** » de la page Population ([17](17-population.md#créer-un-habitant)) commence par un choix : « **Ajouter** » (par défaut), un habitant déjà là, comme avant ; ou « **Prévoir** », un habitant attendu.
- Puis la fiche, la même dans les deux cas, et la question qui suit change de temps :
  - « Ajouter » : « Comment est-il arrivé ? », avec Arrivée, Naissance (faune seulement) et Déjà présent, puis la date et l'heure, comme la [17](17-population.md#créer-un-habitant) ;
  - « Prévoir » : « **Comment va-t-il arriver ?** », avec « **Arrivée** » (par défaut) et « **Naissance** » (faune seulement), sans « Déjà présent ». Puis le **nombre**, facultatif ; la **date prévue**, facultative (vide = sans date ; aujourd'hui ou plus tard dans le fuseau de l'utilisateur, comme une entrée prévue) ; le commentaire, avec l'aide « Repris dans l'entrée du journal » ; et les **consignes**, avec l'aide de la fenêtre « Prévoir » ([15](15-routine.md#fenêtre--prévoir-)).
- Changer de choix garde la fiche, le mouvement s'il reste proposé, le nombre et le commentaire.
- La transaction crée l'habitant et une **entrée prévue** « habitants » qui le désigne, avec le mouvement, le nombre, la date, le commentaire et les consignes. Si l'un est refusé, rien n'est créé. Le nombre suit les bornes de son mouvement (1 à 99 999).
- Après enregistrement : retour sur la page Population, avec la notification « Entrée prévue ».

### Réaliser
- L'arrivée ou la naissance prévue d'un habitant prévu se réalise comme toute entrée prévue ([15](15-routine.md#réaliser)) : par « Fait » ou par le champ « Réalise » du journal, avec les règles de la [17](17-population.md). Son entrée est une première entrée : elle a un nombre, même si la prévision n'en avait pas, et même pour un habitant non compté.
- Pour un habitant prévu, le mouvement de l'entrée est une **arrivée** ou une **naissance** (faune seulement), quel que soit celui de la prévision. Un autre mouvement est refusé, avec le message « Cet habitant n'est pas encore arrivé : notez son arrivée ou sa naissance » sur le champ mouvement. Une naissance pour un habitant prévu de la flore est refusée par la règle de la [17](17-population.md#mouvements), avec son message, qui passe en premier. Cela vaut pour toute entrée de cet habitant, liée ou non à une prévision.
- L'entrée rend l'habitant actuel. Ses autres arrivées prévues restent : elles désignent désormais un habitant actuel.

### Arrivée partielle
- Quand une **arrivée prévue avec un nombre** est réalisée par une **arrivée** d'un nombre **inférieur**, la prévision n'est pas supprimée : son nombre devient la **différence**, et elle garde sa date, son commentaire et ses consignes. 10 néons prévus, 6 arrivés : 4 restent prévus.
- La règle vaut pour tout habitant, prévu ou déjà présent, et quelle que soit l'origine de la réalisation : « Fait », champ « Réalise » du journal, `create_log_entry` avec `plannedEntryId`.
- Dans les autres cas, la réalisation supprime la prévision, comme avant : une arrivée prévue **sans nombre** ; une arrivée d'un nombre **égal ou supérieur** ; une réalisation par un autre mouvement qu'une arrivée ; une **naissance prévue**, qui n'a jamais de reste ; toute prévision d'une autre catégorie ou d'un autre mouvement.
- La prévision est modifiée dans la transaction qui crée l'entrée, après l'avoir verrouillée, comme la suppression ([15](15-routine.md#réaliser)) : le reste se calcule sur son nombre relu sous verrou.
- Comme pour toute réalisation, rien ne relie ensuite l'entrée et la prévision : modifier ou supprimer l'arrivée de 6 ne change pas les 4 qui restent prévus. Si c'était la seule entrée d'un habitant, il redevient prévu, avec 4.
- Après enregistrement, « **N restent prévus** » complète le texte de la notification de l'entrée, sans notification de plus (« Entrée ajoutée au journal. 4 restent prévus. »), accordé au nombre.

### Renoncer
- Renoncer à une arrivée ou naissance prévue la supprime, comme toute entrée prévue ([15](15-routine.md)).
- Si l'habitant qu'elle désigne n'a **aucune entrée** et que, cette prévision supprimée, **plus rien ne le désigne** (ni tâche récurrente, ni entrée prévue), sa **fiche est supprimée** dans la même transaction. Rien ne reste d'un habitant qu'on n'a jamais eu. Sinon la fiche reste.
- Seul le renoncement à une **arrivée ou naissance prévue** supprime une fiche. Renoncer à une prévision d'un autre mouvement, ou sans mouvement, ne la supprime jamais, même s'il laisse un habitant sans entrée que plus rien ne désigne : c'est un ancien habitant, que seul le propriétaire supprime ([17](17-population.md#supprimer-un-habitant)).
- La confirmation (`AlertDialog` de la [15](15-routine.md#lignes)) avertit quand la fiche sera supprimée : « La fiche de {nom affiché} sera aussi supprimée ». L'avertissement est calculé à l'affichage de la page ; la transaction refait le contrôle, et c'est son résultat qui compte.
- Le propriétaire et les **membres** peuvent renoncer, même quand la fiche est supprimée : cette suppression n'est pas celle d'un habitant de la [17](17-population.md#supprimer-un-habitant), réservée au propriétaire, puisque la fiche n'a jamais eu d'entrée.
- **Concurrence** : la transaction verrouille le bac (partagé), la prévision, puis la ligne de l'habitant, dans l'ordre de la [17](17-population.md#nombre-adr-0015), et relit ses entrées et ce qui le désigne avant de supprimer la fiche. Une entrée, une tâche ou une prévision qui désigne l'habitant au même moment l'emporte ou attend : la fiche n'est jamais supprimée sous elle, et une écriture qui la trouve supprimée est refusée avec le message « habitant introuvable » de la [17](17-population.md#ajouts-à-la-feature-13), jamais une erreur serveur.
- Après le renoncement, retour sur la page d'où l'on vient, avec la notification « Entrée prévue abandonnée » ; depuis la page de l'habitant dont la fiche vient d'être supprimée, retour sur la page Population.

### Modifier la prévision d'un habitant prévu
- Une arrivée ou naissance prévue qui désigne un habitant prévu se modifie avec la fenêtre « Prévoir » ([15](15-routine.md#fenêtre--prévoir-)). Sa date, son nombre (vidé compris), son commentaire et ses consignes se modifient. Son mouvement passe d'arrivée à naissance et inversement, naissance pour la faune seulement.
- Sont refusés, avec un message sur le champ : un changement de **catégorie** (le choix n'est pas proposé), un changement d'**habitant** (le champ est affiché, non modifiable), un mouvement autre qu'arrivée ou naissance, ou pas de mouvement.
- Pour un habitant qui n'est pas prévu, une entrée prévue « habitants » se modifie comme avant ([17](17-population.md#ajouts-à-la-feature-15)).

### Prévoir une autre arrivée
- Une autre arrivée ou naissance prévue d'un habitant, prévu ou non, se crée depuis la fenêtre « Prévoir » ([15](15-routine.md#fenêtre--prévoir-)), en choisissant l'habitant. Un habitant prévu peut ainsi avoir plusieurs prévisions (5 néons samedi, 5 autres le mois prochain).
- Dans le champ habitant de cette fenêtre, la liste a les trois groupes du formulaire du journal ([Journal](#journal)) ; le groupe « Prévus » n'est proposé qu'en « Une fois », et un habitant prévu n'y propose que l'arrivée et la naissance. Passer en « Régulièrement » avec un habitant prévu choisi vide le champ habitant.

### Page « Population » (`/vivariums/:id/population`)
- Un habitant prévu apparaît dans la section « **Prévu** » ([17](17-population.md#page--population--vivariumsidpopulation)) par ses arrivées et naissances prévues, et sous « **Faune** » ou « **Flore** », à son rang par nom affiché, avec les habitants actuels. Il n'est ni dans « Anciens habitants », ni dans « N habitants ».
- Sa ligne, lien vers sa page comme celle de tout habitant, montre à la place du nombre actuel le nombre prévu, « **7 prévus** » (accordé, en gris), somme des nombres de ses arrivées et naissances prévues ; « **Prévu** » quand aucune n'a de nombre. À la place de « Depuis le », la première d'entre elles dans l'ordre de la section « Prévu » : « **Arrivée jeudi 24 décembre** », « Naissance samedi 26 décembre » ou « Arrivée sans date ».
- Dans la section « Prévu », le nom affiché d'un habitant, dans le titre d'une ligne qui en désigne un, est un lien vers sa page, prévu ou non, comme dans le journal.
- Sans habitant actuel ni ancien, mais avec un habitant prévu, la page n'affiche ni l'état vide ni « Aucun habitant pour l'instant » : les habitants prévus sont sous « Faune » ou « Flore ».

### Page d'un habitant prévu (`/vivariums/:id/population/:inhabitantId`)
- Même en-tête que tout habitant ([17](17-population.md#page-dun-habitant-vivariumsidpopulationinhabitantid)), **sans** l'action principale « Nouvelle entrée » ; le menu `⋯` ne contient que « Modifier la fiche ». « Supprimer » n'y est jamais : une fiche prévue se supprime par le renoncement.
- Sous l'en-tête, à la place du nombre : « **Pas encore arrivé** », ou « **Pas encore né** » quand toutes ses arrivées et naissances prévues sont des naissances ; ses autres prévisions n'y comptent pas.
- Puis la section « **Prévu** », comme celle de la page de tout habitant ([17](17-population.md#prévu-dun-habitant)) : chaque ligne a le rond « Fait » et le menu `⋯` avec « Modifier » et « Renoncer » ([ui.md](../ui.md#actions)). Elle prend toute la largeur : ni synthèse, ni courbe, ni liste d'entrées.
- « Fait » depuis cette page revient sur la page de l'habitant (`from=inhabitant`), qui affiche alors son nombre et sa première entrée.
- Sur un vivarium archivé, la page reste consultable, sans « Fait » ni menu, comme la [17](17-population.md#prévu-dun-habitant).

### Journal
- Dans le formulaire d'une entrée « habitants » (fenêtres « Ajouter » et « Nouvelle entrée »), la liste des habitants a trois groupes : les habitants actuels, puis « **Prévus** », par nom affiché, puis « Anciens habitants ». Une option d'habitant prévu affiche son nom affiché suivi de « prévu » (« Néon bleu · prévu »).
- Pour un habitant prévu, le mouvement ne propose que « Arrivée » et « Naissance » (« Naissance » pour la faune seulement), et le nombre est requis.
- Avec seulement des habitants prévus, le formulaire affiche ses champs : le message « Ce bac n'a pas encore d'habitant » de la [17](17-population.md#ajouts-à-la-feature-13) n'apparaît que sans aucun habitant.
- **Présélection** du champ « Réalise » : pour un habitant prévu, la présélection choisit, parmi ses arrivées et naissances prévues **quelle que soit leur date** (à venir ou sans date compris), celles dont le **mouvement est celui saisi** ; s'il y en a plusieurs, la première dans l'ordre du champ (dues, puis par date, puis sans date). Sans mouvement saisi, ou si aucune n'a le mouvement saisi, la règle de la [17](17-population.md#ajouts-à-la-feature-15) s'applique : une naissance saisie ne présélectionne jamais une arrivée prévue. Pour les autres habitants, cette règle ne change pas.
- La modification d'une entrée ne propose pas le groupe « Prévus » : l'habitant d'une entrée ne change pas ([17](17-population.md#ajouts-à-la-feature-13)).

### Qui peut faire quoi
- Propriétaire et membres prévoient un habitant, modifient sa fiche et sa prévision, la réalisent et y renoncent, même quand le renoncement supprime la fiche. L'action de la policy est celle des relevés.
- Toute route passe par `VivariumPolicy` : 404 pour un utilisateur qui n'est ni propriétaire ni membre.
- **Vivarium archivé** : prévoir, modifier, réaliser et renoncer sont refusés avec la notification « bac archivé », y compris une requête envoyée pendant l'archivage, comme la [17](17-population.md#qui-peut-faire-quoi).

### Hors périmètre
- Le **bac en projet** et la préparation d'un bac avant sa mise en service : ils viendront avec Conception ([vision](../vision.md#vie-du-bac)). Un habitant ne se prévoit que dans un bac en service.
- Le **matériel** prévu.
- Tout commentaire sur les habitants prévus (compatibilité, volume) : il viendra avec le conseiller.

### Ajouts à la feature 16
- Prévoir un nouvel habitant émet `InhabitantCreated` (sujet `log`) et `PlannedEntryCreated` (sujet `routine`), après la validation de la transaction : l'écriture touche deux sujets, elle émet un event par sujet.
- Un renoncement qui supprime aussi la fiche émet `PlannedEntryDropped` et `InhabitantDeleted`, de même.
- Une réalisation qui laisse un reste émet seulement `LogEntryRecorded`, comme celle qui supprime la prévision.
- L'état prévu d'un habitant change aussi sur un signal `routine` seul : une arrivée prévue créée pour un ancien habitant sans entrée, un renoncement qui garde la fiche. Les pages qui ont le formulaire d'entrée (tableau de bord, graphe, « À faire », agenda global) rechargent donc la liste des habitants du formulaire sur le signal `routine` comme sur `log`.

### Assistants ([08](08-mcp.md))
Mêmes validators, policy et services que l'interface. Un assistant ne renonce à rien : il ne supprime donc jamais une fiche prévue.

| Outil | Changement |
|---|---|
| `create_inhabitant` | Accepte `planned` (facultatif, faux par défaut). Avec `planned: true` : `movement` vaut `arrival` (défaut) ou `birth`, `quantity` est facultatif, `dueOn` (date locale `YYYY-MM-DD`, facultative) et `instructions` sont acceptés, `comment` va dans la prévision ; `occurredAt` est refusé. Sans `planned`, `dueOn` et `instructions` sont refusés. Résultat : l'habitant et son entrée prévue |
| `list_inhabitants` | Renvoie toujours les habitants prévus, avec `planned: true`, sans nombre, ni instant de première entrée, ni départ ; `planned: false` pour les autres |
| `list_planned_entries`, `list_agenda` | Les prévisions d'un habitant prévu, comme les autres, avec l'identifiant et le nom affiché de l'habitant |
| `create_log_entry` | Avec `plannedEntryId`, une arrivée partielle laisse le reste prévu ; le résultat donne alors le nombre qui reste prévu. Un mouvement autre qu'arrivée ou naissance pour un habitant prévu est refusé |
| `create_planned_entry`, `update_planned_entry`, `create_recurring_task`, `update_recurring_task` | Les refus de [Ce qui le désigne](#habitant-prévu-context-adr-0016) et de [Modifier la prévision](#modifier-la-prévision-dun-habitant-prévu) |

- La description de `create_inhabitant` dit quand utiliser `planned: true` : un habitant attendu, pas encore dans le bac. Celle de `create_log_entry` dit qu'une arrivée moins nombreuse que prévu laisse le reste prévu.
- Les instructions du serveur MCP citent les habitants prévus : un habitant attendu se crée avec `create_inhabitant` et `planned: true`, et arrive en réalisant sa prévision.
- Les logs d'un appel ne contiennent ni l'espèce, ni le nom, ni le nombre, ni le commentaire, ni les consignes.

### Ajouts à la feature 11
- La table « Ce que chacun peut faire » précise que le renoncement d'un membre peut supprimer la fiche d'un habitant prévu.

### Ajouts à la feature 09
- La fenêtre « Nouvel habitant » garde sa saisie après une erreur réseau, en « Prévoir » comme en « Ajouter ».

## Données
`inhabitants` (création, suppression par renoncement) ; `planned_entries` (création, modification du nombre par une arrivée partielle, suppression) ; `log_entries` (lecture : un habitant sans entrée) ; `recurring_tasks` (lecture : ce qui désigne un habitant) ([data-model](../data-model.md#inhabitants)). Aucune colonne ni table nouvelle.

## Routes et pages
Aucune route nouvelle.

| Méthode | Route | Changement |
|---|---|---|
| POST | `/vivariums/:id/population` (`inhabitants.store`) | Accepte `planned` avec `dueOn` et `instructions` |
| GET | `/vivariums/:id/population` (`inhabitants.index`) | Habitants prévus dans la section « Prévu », avertissement du renoncement |
| GET | `/vivariums/:id/population/:inhabitantId` (`inhabitants.show`) | Page d'un habitant prévu |
| POST | `/vivariums/:id/log-entries` (`log_entries.store`) | Arrivée partielle, mouvement d'un habitant prévu |
| PUT | `/vivariums/:id/planned-entries/:plannedEntryId` (`planned_entries.update`) | Refus de [Modifier la prévision](#modifier-la-prévision-dun-habitant-prévu) |
| DELETE | `/vivariums/:id/planned-entries/:plannedEntryId` (`planned_entries.destroy`) | Suppression de la fiche ; `from=inhabitant` revient sur la page Population si la fiche est supprimée |

Les pages qui reçoivent les habitants du vivarium pour le formulaire d'entrée ([17](17-population.md#routes-et-pages)) reçoivent aussi, pour chacun, s'il est prévu, sans requête par habitant. Les pages qui affichent des entrées prévues reçoivent, pour chaque prévision « habitants », si y renoncer supprimerait la fiche de son habitant, sans requête par prévision.

## Critères d'acceptation

### Habitant prévu et création
- **PLI-1** Prévoir l'habitant « Néon bleu » (faune, compté), arrivée de 10 le 20 décembre, avec des consignes, crée dans la même transaction la fiche et une entrée prévue « habitants » `arrival` de 10, datée, avec ses consignes, et aucune entrée du journal ; la page Population, rendue par le serveur (SSR), l'affiche dans « Prévu » (« Arrivée · Néon bleu · 10 ») et sous « Faune » avec « 10 prévus » et « Arrivée » suivi du jour et de la date, pas dans « Anciens habitants », et « N habitants » ne le compte pas.
- **PLI-2** Prévoir sans nombre ni date est accepté ; une naissance prévue pour la flore, « Déjà présent » (`census`) en mode Prévoir, une date passée, un nombre de 0 ou de 100 000 sont refusés avec un message sur le champ, et rien n'est créé.
- **PLI-3** Un habitant prévu « Néon bleu » sans nom fait refuser un deuxième « néon bleu » sans nom sur le même bac, ajouté ou prévu ; son espèce figure dans les suggestions d'espèces.
- **PLI-4** Une tâche récurrente, un comptage prévu ou une entrée prévue sans mouvement qui désigne un habitant prévu sont refusés avec le message sur le champ habitant ; une deuxième arrivée prévue pour lui est acceptée.

### Réaliser et arrivée partielle
- **PLI-5** « Fait » sur l'arrivée prévue de 10 d'un habitant prévu, avec 10, crée l'arrivée, supprime la prévision, et l'habitant est actuel avec 10 ; une réalisation sans nombre est refusée et rien n'est créé.
- **PLI-6** Avec 6 sur une arrivée prévue de 10, l'arrivée de 6 est créée, la prévision reste avec 4, la même date, le même commentaire et les mêmes consignes, et la notification dit « 4 restent prévus » ; avec 12, la prévision est supprimée. Supprimer ensuite l'arrivée de 6 laisse la prévision à 4. La même règle vaut pour une arrivée prévue de 5 sur un habitant actuel, par « Fait », par le champ « Réalise » du journal et par `create_log_entry` avec `plannedEntryId`.
- **PLI-7** Une arrivée prévue sans nombre, une naissance prévue de 20 réalisée par une naissance de 8, et une arrivée prévue de 10 réalisée par une naissance de 3 suppriment chacune la prévision.
- **PLI-8** Une mort, un retrait ou un comptage saisis sur un habitant prévu sont refusés avec le message sur le mouvement ; une naissance sur un habitant prévu de la faune est acceptée et le rend actuel ; sur un habitant prévu de la flore, elle est refusée avec le message de la flore.
- **PLI-9** Deux arrivées de 6 envoyées en même temps sur une arrivée prévue de 10 : la première laisse 4 prévus ; la seconde relit la prévision sous verrou, y trouve 4 et la supprime. Jamais deux restes, ni un nombre prévu négatif.

### Renoncer
- **PLI-10** Renoncer à la seule arrivée prévue d'un habitant prévu supprime la prévision et la fiche dans la même transaction ; la confirmation affiche « La fiche de Néon bleu sera aussi supprimée ». Avec deux arrivées prévues, renoncer à l'une garde la fiche, sans avertissement.
- **PLI-11** Renoncer à l'arrivée prévue d'un habitant actuel, ou d'un habitant sans entrée qu'une tâche récurrente désigne encore, garde sa fiche, sans avertissement ; renoncer, par un membre, au seul comptage prévu d'un ancien habitant sans entrée garde aussi sa fiche.
- **PLI-12** Un membre renonce à la dernière arrivée prévue d'un habitant prévu : la fiche est supprimée. Une entrée du journal créée sur cet habitant pendant le renoncement est soit enregistrée (et la fiche reste), soit refusée avec « habitant introuvable », sans erreur serveur.
- **PLI-13** Renoncer depuis la page d'un habitant prévu dont la fiche est supprimée revient sur la page Population ; sinon, sur la page d'où l'on vient.

### Modifier
- **PLI-14** Sur l'arrivée prévue d'un habitant prévu, modifier la date, le nombre (vidé compris), le commentaire, les consignes, et passer en naissance (faune) est accepté ; changer la catégorie, l'habitant, passer en comptage ou retirer le mouvement est refusé et la prévision reste inchangée.

### Pages et journal
- **PLI-15** La page d'un habitant prévu, rendue par le serveur (SSR), affiche « Pas encore arrivé » (« Pas encore né » avec seulement une naissance prévue), la section « Prévu » dont chaque ligne a le rond « Fait » et le menu `⋯` avec « Modifier » et « Renoncer », sans nombre, liste d'entrées ni « Nouvelle entrée », et son menu n'a que « Modifier la fiche », pour le propriétaire comme pour un membre. « Fait » depuis cette page y revient avec le nombre.
- **PLI-16** Dans « Prévu » de la page Population, le nom affiché d'une ligne qui désigne un habitant est un lien vers sa page ; avec seulement un habitant prévu, la page affiche la section « Prévu » puis l'habitant sous son groupe, sans l'état vide ni « Aucun habitant pour l'instant ». Un habitant prévu sans nombre affiche « Prévu » à la place de son nombre, et sa date est celle de sa première arrivée ou naissance prévue.
- **PLI-17** Les données de la fenêtre contiennent les habitants actuels, prévus puis anciens, chacun marqué prévu ou non ; le nombre de requêtes de l'agenda global est le même avec 1 et 10 habitants prévus par vivarium, et celui de la page Population avec 1 et 10 prévisions.
- **PLI-18** La présélection du champ « Réalise » choisit, pour un habitant prévu et une arrivée saisie, son arrivée prévue sans date ou à venir, la première de deux dans l'ordre du champ ; une naissance saisie sur cet habitant ne la présélectionne pas ; pour un habitant actuel, une arrivée prévue à venir n'est toujours pas présélectionnée.
- **PLI-19** Un habitant actuel dont toutes les entrées sont supprimées alors qu'une arrivée prévue le désigne devient prévu : il quitte « Anciens habitants » et sa page affiche « Pas encore arrivé ».

### Accès
- **PLI-20** Un utilisateur qui n'est ni propriétaire ni membre reçoit 404 en prévoyant un habitant ; sur un vivarium archivé, prévoir, modifier, réaliser et renoncer sont refusés avec la notification « bac archivé », et la page d'un habitant prévu est consultable sans « Fait » ni menu.

### Assistants
- **PLI-21** `create_inhabitant` avec `planned: true`, `dueOn` et `instructions` crée l'habitant et son entrée prévue, sans entrée du journal ; `occurredAt` avec `planned: true`, `dueOn` sans `planned` et `movement: "census"` avec `planned: true` sont refusés dans la langue de l'utilisateur.
- **PLI-22** `list_inhabitants` renvoie un habitant prévu avec `planned: true` et sans nombre, même sans `includeFormer` ; `list_planned_entries` renvoie sa prévision avec l'habitant. `create_log_entry` avec `plannedEntryId` et une arrivée partielle renvoie le nombre qui reste prévu. Aucun outil ne renonce ni ne supprime une fiche.
- **PLI-23** Les logs d'un appel d'outil des habitants prévus ne contiennent ni espèce, ni nom, ni nombre, ni commentaire, ni consignes ; les instructions du serveur MCP citent les habitants prévus.

### Mise à jour en direct
- **PLI-24** Prévoir un habitant émet `InhabitantCreated` et `PlannedEntryCreated`, un renoncement qui supprime la fiche `PlannedEntryDropped` et `InhabitantDeleted`, une arrivée partielle seulement `LogEntryRecorded`, chacun après la validation de la transaction ; une écriture refusée n'émet rien.

### Langues
- **PLI-25** Les libellés « Ajouter », « Prévoir », « Comment va-t-il arriver ? », « Date prévue », « Prévus », « prévu », « Pas encore arrivé », « Pas encore né », « N restent prévus » et « N prévus » (accordés au nombre), l'avertissement du renoncement et les messages de refus existent en `fr` et en `en`.
