# 13 — Journal

> La [refonte de l'interface](19-interface-redesign.md) change la fenêtre « Ajouter » et la page Journal, réunie à l'historique dans « [Activité](20-activity.md) ». Cette page décrit ce qui est en place tant que l'étape concernée n'est pas livrée.

## Objectif
Noter ce qui a été fait à un bac en dehors des mesures (changement d'eau, compensation d'évaporation, ajout de produit, entretien, taille, note), pour retrouver quand et comment, et préparer ce qui s'appuiera dessus : repères sur les graphes, population, matériel, routine ([vision](../vision.md#vie-du-bac)).

## User stories
- En tant qu'utilisateur, je veux noter en quelques secondes un changement d'eau et son volume, et voir quel pourcentage du bac il représente.
- En tant qu'utilisateur, je veux noter un ajout de produit avec sa dose, sans ressaisir à chaque fois le nom exact et l'unité.
- En tant qu'utilisateur, je veux noter que j'ai complété le niveau d'eau après évaporation, sans forcément mesurer combien.
- En tant qu'utilisateur, je veux noter un entretien en reprenant le nom d'une tâche déjà saisie, une taille ou une simple remarque sur mon bac.
- En tant qu'utilisateur, je veux relire le journal de mon bac, jour par jour, et le filtrer par catégorie (« quand ai-je changé l'eau pour la dernière fois ? »).
- En tant que membre d'un bac partagé, je veux tenir le journal comme le propriétaire, et voir qui a fait quoi.
- En tant qu'utilisateur, je veux qu'un assistant puisse lire et tenir le journal de mon bac.

## Règles métier

### Entrée du journal ([CONTEXT](../CONTEXT.md#journal), [ADR 0011](../adr/0011-entree-journal-table-unique.md), [ADR 0012](../adr/0012-journal-distinct-des-mesures.md))
- Une entrée appartient à un vivarium, a **une seule catégorie**, un instant, un auteur, les champs propres à sa catégorie et un commentaire.
- Plusieurs entrées peuvent avoir le même instant, de même catégorie ou non : un dimanche d'entretien se note en plusieurs entrées (changement d'eau, entretien, ajout de produit). Il n'y a pas de contrainte d'unicité.
- Une entrée n'est pas une mesure : elle n'a ni plage cible ni tuile, et n'apparaît ni dans l'historique des relevés, ni dans le dernier relevé, ni sur les graphes (repères prévus par « Journal sur les graphes »).

### Catégories
Liste fixe, définie dans le code (`app/catalog/log_categories.ts`) ; libellés dans l'i18n, icônes dans l'interface.

| Code | fr / en | Champs propres | Commentaire | Vivariums |
|---|---|---|---|---|
| `water_change` | changement d'eau / water change | volume en litres, **requis** | facultatif | aquarium, paludarium |
| `top_off` | compensation d'évaporation / top-off | volume en litres, facultatif | facultatif | aquarium, paludarium |
| `product` | ajout de produit / product dosing | nom du produit **requis** ; dose et unité facultatives | facultatif | tous |
| `maintenance` | entretien / maintenance | tâche, **requise** (ce qui a été fait) | facultatif | tous |
| `pruning` | taille / pruning | — | facultatif | tous |
| `note` | note / note | — | **requis** | tous |

- `water_change` et `top_off` sont refusés sur un terrarium, et n'y sont proposés ni dans le formulaire ni dans le filtre.
- Une **compensation d'évaporation** est de l'eau ajoutée sans en retirer, pour revenir au niveau habituel. Ce n'est pas un changement d'eau : rien n'est renouvelé. Son volume est facultatif, car on complète souvent jusqu'au niveau sans mesurer.
- **Champ étranger à la catégorie** : le serveur refuse, avec un message sur le champ, tout champ propre à une autre catégorie que celle envoyée, s'il n'est pas vide. Le formulaire n'envoie que les champs de la catégorie choisie.
- La catégorie « habitants » (`inhabitants`) est ajoutée par la [17](17-population.md#ajouts-à-la-feature-13), avec ses règles propres. Le nourrissage et le matériel viendront avec leurs features.

### Champs
- **Date et heure** : défaut maintenant, saisies et affichées dans le **fuseau de l'utilisateur**, avec les mêmes règles que le relevé ([06](06-measures.md#relevé-adr-0006)) : pas dans le futur (tolérance 5 minutes), pas antérieure à la mise en service (comparée sur la date locale), heure inexistante refusée, heure ambiguë ramenée à sa première occurrence, **tronquée à la minute**.
- **Date inchangée à la modification** : si la date et l'heure envoyées sont celles qu'affiche l'entrée dans le fuseau de l'utilisateur, l'instant enregistré est conservé (seconde occurrence d'une heure répétée comprise) et **n'est pas revalidé**. La mise en service est une date sans fuseau : une entrée valide pour un membre d'un autre fuseau peut tomber, vue d'ici, la veille de la mise en service, et doit rester corrigeable. Une date ou une heure modifiée suit les règles de la création.
- **Nombres** (volume, dose) : champs texte à clavier décimal, comme les valeurs d'un relevé. Virgule et point acceptés ; les zéros finaux ne comptent pas comme décimales (`20,500` vaut 20,5). Affichés sans zéros forcés et selon la langue (`5,5` / `5.5`).
- **Volume** (`water_change`, `top_off`) : en litres, > 0, au plus 999 999,99, deux décimales au plus (une compensation se compte en dizaines de millilitres). Requis pour un changement d'eau, facultatif pour une compensation. Aucun plafond lié au volume du bac : une remise en eau complète dépasse 100 %.
- **Pourcentage du changement d'eau** : affiché pour un changement d'eau seulement, jamais pour une compensation, si le vivarium a un volume net, arrondi à l'entier le plus proche, la demie vers le haut (« 20 L · 33 % ») ; quand la valeur avant arrondi est inférieure à 1 %, « < 1 % » ; au-delà de 100 %, tel quel (« 150 % »). Calculé **à l'affichage** avec le volume net actuel : il n'est pas enregistré, et corriger le volume du bac change les pourcentages passés. Le formulaire d'un changement d'eau l'affiche sous le champ du volume pendant la saisie, avec le volume net du bac (« Soit 21 % du bac (120 L). »), seulement pour un volume que le serveur accepterait.
- **Produit** (`product`) : nom libre, 1 à 100 caractères, espaces de début et de fin retirés (un nom fait d'espaces est vide). La casse est gardée telle que saisie.
- **Dose** et **unité** (`product`) : facultatives **ensemble** (les deux ou aucune). Dose > 0, au plus 99 999,99, deux décimales au plus. Unité dans une liste fixe, libellé accordé au nombre par l'i18n (« 1 goutte », « 3 gouttes ») :

  | Code | fr | en |
  |---|---|---|
  | `ml` | mL | mL |
  | `l` | L | L |
  | `g` | g | g |
  | `mg` | mg | mg |
  | `drop` | goutte / gouttes | drop / drops |
  | `tablet` | comprimé / comprimés | tablet / tablets |
  | `scoop` | dosette / dosettes | scoop / scoops |
  | `pump` | pression / pressions | pump / pumps |

- **Tâche** (`maintenance`) : ce qui a été fait, en quelques mots (« Rinçage du préfiltre »). Texte libre, 1 à 100 caractères, espaces de début et de fin retirés, casse gardée telle que saisie.
- **Commentaire** : au plus 2 000 caractères, espaces de début et de fin retirés ; vide = absent. Requis pour `note`.

### Suggestions de produits
- Le champ produit propose les noms déjà saisis dans les entrées `product` des vivariums que l'utilisateur voit (propriétaire ou membre, archivés compris), 100 au plus, du plus récemment utilisé au plus ancien (`occurred_at` de l'entrée la plus récente du produit, puis identifiant). Saisir un nom absent des suggestions reste possible.
- Deux noms qui ne diffèrent que par la casse sont un seul produit (`Easy-Life Profito` et `easy-life profito`), affiché avec la casse de son entrée la plus récente. Les accents et les espaces intérieurs distinguent deux produits.
- Les suggestions ne sont pas envoyées avec la page : elles sont chargées quand la catégorie « ajout de produit » est choisie dans le formulaire, par un rechargement partiel de cette seule prop. Si le chargement échoue faute de réseau, le champ reste un champ libre, sans notification.
- Choisir une suggestion **préremplit** :
  - la dose et l'unité de l'entrée la plus récente de ce produit **qui a une dose, sur ce vivarium** ;
  - à défaut, l'unité seule de l'entrée la plus récente de ce produit qui a une dose sur un autre vivarium visible (la dose dépend du volume du bac) ;
  - sinon rien.
- Les champs préremplis restent modifiables. La dose et l'unité vont ensemble : dès que l'utilisateur a rempli ou modifié l'une des deux, aucune n'est écrasée, y compris, à la modification, les valeurs de l'entrée. Tant que chacune est vide ou contient encore la valeur préremplie, elles suivent le produit : changer de produit les remplit avec la dose et l'unité du nouveau, ou les vide si le nouveau nom n'en a pas, pour ne pas enregistrer la dose d'un autre produit. Cet état est gardé, à la modification, quand on change de catégorie puis qu'on y revient.
- Un nom de produit ne révèle rien d'un vivarium que l'utilisateur ne voit pas : un ancien membre ne reçoit plus les produits du bac qu'il a quitté.

### Suggestions de tâches
- Le champ tâche propose les tâches déjà saisies dans les entrées `maintenance`, avec les règles des suggestions de produits : vivariums que l'utilisateur voit, archivés compris, 100 au plus, de la plus récemment utilisée à la plus ancienne, sans doublon de casse (affichée avec la casse de son entrée la plus récente), chargées quand la catégorie « entretien » est choisie, échec réseau sans notification. Saisir une tâche absente des suggestions reste possible.
- Choisir une suggestion ne préremplit rien d'autre.

### Auteur
- L'**auteur** est l'utilisateur qui a créé l'entrée, y compris par un assistant ([08](08-mcp.md)). Il ne change jamais : une modification par un autre utilisateur le conserve.
- Il est affiché (prénom et nom) sur un vivarium partagé (qui a au moins un membre), et sur toute entrée dont l'auteur n'est pas l'utilisateur qui regarde (entrée d'un ancien membre sur un bac qui n'est plus partagé). Si le compte de l'auteur est supprimé, l'entrée reste, et affiche « compte supprimé ».

### Qui peut faire quoi
- Propriétaire et membres consultent, créent, modifient et suppriment toutes les entrées, quel qu'en soit l'auteur, comme les relevés ([11](11-sharing.md#ce-que-chacun-peut-faire)). L'action de la policy est celle des relevés.
- Toute route passe par `VivariumPolicy` : 404 pour un utilisateur qui n'est ni propriétaire ni membre.
- **Vivarium archivé** : journal consultable, création, modification et suppression refusées avec la notification « bac archivé ». Une requête envoyée pendant l'archivage est refusée de même : sa transaction verrouille le bac en lecture et revérifie qu'il n'est pas archivé, comme un relevé ([06](06-measures.md#vivarium-archivé)).

### Page « Journal » (`/vivariums/:id/log`)
- Section « Journal » de la barre latérale, entre Historique et Paramètres suivis, visible du propriétaire et des membres, et sur un vivarium archivé ([ui.md](../ui.md)). Page de données ; fil d'Ariane `Bac › Journal`.
- En-tête : titre « Journal », action principale « Nouvelle entrée » (bouton flottant sur mobile), masquée sur un vivarium archivé.
- **Filtre par catégorie** (`?category=water_change`) : « Toutes les catégories » ou une catégorie valable pour ce type de vivarium. Une catégorie inconnue, ou non valable pour ce vivarium (`water_change` ou `top_off` sur un terrarium), renvoie une liste vide, avec le message « Aucune entrée de cette catégorie ». Le filtre est rendu par le serveur avec la catégorie de l'URL si elle est valable, « Toutes les catégories » sinon.
- Entrées de la plus récente à la plus ancienne, **regroupées par jour local** (fuseau de celui qui regarde), un en-tête par jour (« Jeudi 3 décembre 2026 »). Dans un jour, par instant décroissant, puis par identifiant décroissant (UUIDv7 : la dernière créée d'abord).
- **Pagination par jours** : 20 jours ayant au moins une entrée par page. Un jour n'est jamais coupé entre deux pages. Filtré, ce sont 20 jours ayant une entrée de cette catégorie. Une page au-delà de la dernière redirige vers la dernière page, avec le même filtre.
- Chaque entrée affiche : icône et libellé de sa catégorie, heure, champs propres (« 20 L · 33 % » ; « 1,5 L » pour une compensation ; « Easy-Life Profito · 5 mL » ; « Rinçage du préfiltre »), commentaire, auteur selon la règle ci-dessus, et un menu `⋯` avec « Modifier » et « Supprimer » (masqué sur un vivarium archivé).
- Sans entrée : un état vide qui explique le journal, avec « Nouvelle entrée » (sauf archivé). Filtré sans résultat : « Aucune entrée de cette catégorie ».
- La page reçoit du serveur les catégories valables pour le vivarium et les unités de dose : le formulaire et le filtre n'en proposent pas d'autres.

### Fenêtre « Ajouter »
- Le tableau de bord et la page d'un graphe ont pour action principale « **Ajouter** » (en : « Add »), qui remplace « Nouveau relevé » ([06](06-measures.md)) : bouton principal de l'en-tête sur desktop, bouton flottant sur mobile, masquée sur un vivarium archivé. Elle ouvre une fenêtre titrée « Ajouter » sur desktop, un panneau qui monte du bas de l'écran sur mobile (`ResponsiveDialog`).
- En haut de la fenêtre, un choix : « **Relevé** », puis les catégories du journal valables pour ce type de vivarium, que les deux pages reçoivent du serveur avec les unités de dose. « Relevé » affiche le formulaire de relevé, inchangé, et crée des mesures ; une catégorie affiche ses champs, la date et l'heure et le commentaire, et crée une entrée du journal. La saisie est commune, pas les données : un relevé n'est pas une entrée ([ADR 0012](../adr/0012-journal-distinct-des-mesures.md)).
- La fenêtre s'ouvre sur « **Relevé** », pour que saisir un relevé ne demande aucun geste de plus qu'avant. Sur un vivarium qui ne suit aucun type, « Relevé » affiche l'invitation à ajouter des mesures suivies ([06](06-measures.md)) ; les catégories restent accessibles.
- Changer de choix garde la date et l'heure saisies ; les autres champs et les erreurs affichées repartent de zéro.
- **Sur la page Journal**, l'action principale est « **Nouvelle entrée** » (en : « New entry ») : la même fenêtre, titrée « Nouvelle entrée », **sans « Relevé »**, puisqu'on y est dans le journal. Elle s'ouvre sur la catégorie du filtre ; sans filtre, sur aucune, et le formulaire attend le choix.
- La fenêtre ne sert qu'à créer. « Modifier le relevé » ouvre le formulaire de relevé sans ce choix, et « Modifier » une entrée ne propose que les catégories : un relevé ne se convertit pas en entrée, ni l'inverse.

### Créer une entrée
- Par « Nouvelle entrée » sur la page Journal, ou par « Ajouter » sur le tableau de bord et les graphes, en choisissant une catégorie.
- Après enregistrement, notification « Entrée ajoutée au journal » et :
  - depuis le tableau de bord ou un graphe : retour au **tableau de bord**, comme un relevé ([06](06-measures.md)) ;
  - depuis la page Journal (le formulaire l'indique par un champ `from=log`) : retour au journal, **page 1**, avec le filtre si la catégorie créée est celle du filtre, sans filtre sinon ;
  - depuis la page « À faire » d'un vivarium (`from=todo`) ou l'agenda global (`from=agenda`) : retour sur cette page ([15](15-routine.md#ajouts-à-la-feature-13)).
- Deux envois du même formulaire créent deux entrées (pas d'unicité) : le bouton est désactivé pendant l'envoi.

### Modifier une entrée
- « Modifier » ouvre le même formulaire, prérempli depuis les données de la liste, qui portent pour chaque entrée sa date et son heure locales (`yyyy-MM-ddTHH:mm`) : il n'y a pas de route de lecture d'une entrée.
- **La catégorie se change**, entre les catégories de cette spec : le formulaire affiche les champs de la nouvelle, et les colonnes que la nouvelle catégorie n'a pas sont vidées à l'enregistrement. Une colonne commune aux deux, le volume entre un changement d'eau et une compensation d'évaporation, garde la valeur envoyée. Ce qui a été saisi dans la fenêtre est gardé quand on change de catégorie, puis qu'on y revient : seules les erreurs affichées repartent de zéro. Toutes les règles de la nouvelle catégorie s'appliquent. Les features suivantes pourront interdire ce changement pour leurs catégories (une entrée qui désigne un habitant).
- L'auteur est conservé.
- Une entrée qui n'existe plus au moment d'enregistrer (supprimée entre-temps) répond 404.
- Après enregistrement, retour au journal avec le même filtre et la même page.

### Supprimer une entrée
- « Supprimer » dans le menu de l'entrée, confirmé par un `AlertDialog` qui rappelle la catégorie et la date. Suppression physique.
- Une entrée déjà supprimée répond 404.
- Retour au journal avec le même filtre et la même page (la dernière page, si celle-ci n'existe plus).

### Assistants ([08](08-mcp.md))
Mêmes validators, policy et services que l'interface. Instants renvoyés en ISO 8601 UTC et en heure locale ; dates saisies en heure **locale sans décalage**, comme `create_reading`. Un assistant ne supprime aucune entrée.

| Outil | Droit | Arguments | Résultat |
|---|---|---|---|
| `list_log_entries` | `read` | `vivariumId`, `category` (facultatif), `from` et `to` (facultatifs, dates locales `YYYY-MM-DD` incluses), `page` (facultatif, défaut 1) | Les entrées, de la plus récente à la plus ancienne, 20 jours par page comme la page Journal : identifiant, catégorie (code et libellé), instant, champs propres, pourcentage du changement d'eau s'il se calcule, commentaire, nom de l'auteur ; nombre de pages |
| `create_log_entry` | `write` | `vivariumId`, `category`, `occurredAt` (facultatif, défaut maintenant), `volumeLiters`, `productName`, `dose`, `doseUnit`, `task`, `comment` selon la catégorie | L'entrée créée |
| `update_log_entry` | `write` | `vivariumId`, `entryId`, au moins un de `occurredAt`, `volumeLiters`, `productName`, `dose` avec `doseUnit`, `task`, `comment` (`null` pour l'effacer) | L'entrée modifiée |
| `list_log_suggestions` | `read` | `vivariumId` | Les produits et les tâches déjà saisis, comme les suggestions du formulaire : pour chaque produit son nom, et la dose et l'unité que le formulaire préremplirait sur ce vivarium ; pour chaque tâche son nom |

- `category` et `doseUnit` sont des chaînes dans le schéma des outils, validées par l'application : une valeur inconnue est refusée dans la langue de l'utilisateur, pas par le SDK en anglais.
- `list_log_entries` : filtre par dates comme `list_readings` ; une catégorie inconnue ou non valable pour le vivarium renvoie une liste vide, comme la page. Le nom de l'auteur est toujours renvoyé, `null` si son compte est supprimé.
- `create_log_entry` suit les règles de la création, sans préremplissage : l'assistant fournit la dose. Un texte vide ou fait d'espaces (`comment`, `productName`, `task`, `doseUnit`) vaut un argument absent, comme un champ vide du formulaire. L'auteur est l'utilisateur de l'application connectée.
- `update_log_entry` **ne retire rien**, sauf le commentaire, et ne change pas la catégorie ; ces corrections passent par l'interface :
  - un argument fourni remplace la valeur, un argument absent la laisse inchangée ;
  - `dose` et `doseUnit` sont toujours fournis ensemble : l'un sans l'autre est refusé ;
  - un argument étranger à la catégorie de l'entrée est refusé ;
  - un `comment`, un `productName` ou une `task` vide ou fait d'espaces est refusé : rien ne se vide, sauf le commentaire ;
  - `comment: null` efface le commentaire, sauf sur une note, où il est refusé : un `null` explicite ne se confond ni avec un argument absent ni avec un texte vide envoyé par erreur ;
  - sans aucun argument à modifier : refusé ;
  - `occurredAt` suit les règles de date de la création, et un `occurredAt` égal à l'heure locale de l'entrée la laisse inchangée, sans revalidation ;
  - refus sur un vivarium archivé.
- Une entrée introuvable donne l'erreur « entrée introuvable » : `entryId` qui n'est pas un UUID, entrée d'un autre vivarium, entrée supprimée entre-temps.
- **Réutiliser les noms** : les descriptions de `create_log_entry` et de `update_log_entry` demandent à l'assistant d'appeler `list_log_suggestions` avant un ajout de produit ou un entretien, et de reprendre tel quel un nom de produit ou de tâche existant quand il désigne la même chose, plutôt que d'en écrire une variante (« Profito » pour « Easy-Life Profito »). C'est une consigne, pas un contrôle : un nom nouveau est accepté.
- Les logs d'un appel ne contiennent ni le commentaire, ni le nom du produit, ni la tâche, ni le volume, ni la dose ([08](08-mcp.md#journalisation)).
- `get_vivarium` ne change pas.

### Ajouts à la feature 08
- Écran de consentement : la description du droit `read` cite la lecture du journal, celle du droit `write` la création et la correction de ses entrées. Profil : la description de la section « Applications connectées » cite le journal.
- Les instructions du serveur MCP présentent le journal (ce qui a été fait au bac : changements d'eau, produits, entretien) à côté des paramètres.

### Ajouts à la feature 04
- La mise en service ne peut pas être déplacée après la date locale de la plus ancienne **mesure ou entrée du journal** du vivarium : la plus ancienne des deux dates borne la mise en service, et le message l'indique (« … après la première mesure ou entrée du journal, le {date} »). Comme aujourd'hui, la règle ne s'applique que si la date de mise en service change.

### Ajouts à la feature 03
- Supprimer un compte garde les entrées du journal qu'il a créées sur les vivariums des autres, sans auteur (« compte supprimé »), qu'il en soit encore membre ou non. Supprimer le compte d'un propriétaire supprime ses vivariums et leur journal.

### Ajouts à la feature 09
- Le formulaire d'une entrée garde sa saisie après une erreur réseau, comme le relevé.
- Le chargement des suggestions de produits et de tâches est le seul rechargement partiel qui échoue sans notification « Pas de connexion ».

## Données
`log_entries` (création, lecture, modification, suppression) ([data-model](../data-model.md#log_entries)) ; `vivariums` (lecture : `kind`, `volume_liters`, `started_on`, `archived_at`, relu sous verrou partagé dans les transactions d'écriture ; validation de la modification de `started_on`) ; `users` (nom de l'auteur) ; `vivarium_members` (vivariums visibles, pour les suggestions de produits et de tâches).

## Routes et pages
| Méthode | Route | Action | Page |
|---|---|---|---|
| GET | `/vivariums/:id/log` | `log_entries.index` | `log_entries/index` |
| POST | `/vivariums/:id/log` | `log_entries.store` | — (fenêtre sur `log_entries/index`, `vivariums/show` et `charts/show`) |
| PUT | `/vivariums/:id/log/:entryId` | `log_entries.update` | — |
| DELETE | `/vivariums/:id/log/:entryId` | `log_entries.destroy` | — |

`:entryId` est contraint au format UUID ; une entrée qui n'appartient pas au vivarium de l'URL répond 404.

Les trois pages reçoivent les catégories valables pour le vivarium et les unités de dose. Les suggestions de produits et celles de tâches sont deux props facultatives, absentes du premier rendu et chargées chacune par rechargement partiel. Sur `vivariums/show` et `charts/show`, les props coûteuses (tuiles, série) sont évaluées à la demande : présentes au premier rendu, elles ne sont pas recalculées par ce rechargement partiel.

## Critères d'acceptation

### Création et validation
- **LOG-1** Créer un changement d'eau de `20,5` L sur un aquarium de 60 L enregistre une entrée `water_change` de 20,5 L avec l'utilisateur comme auteur ; le journal rendu par le serveur (SSR) l'affiche avec « 20,5 L · 34 % ». `20.5` et `20,500` donnent la même entrée. Sur un bac sans volume net, seul « 20,5 L » est affiché.
- **LOG-2** Un changement d'eau sur un terrarium est refusé ; les catégories envoyées aux pages d'un terrarium ne contiennent ni `water_change` ni `top_off`, celles d'un aquarium et d'un paludarium les contiennent.
- **LOG-3** Un changement d'eau sans volume, avec un volume de 0, de `1000000` ou de `20,555` est refusé avec un message sur le champ, et rien n'est créé ; `999999,99` et `0,25` sont acceptés.
- **LOG-4** Un champ étranger à la catégorie envoyée (un nom de produit avec `water_change`, un volume avec `note`) est refusé, à la création comme à la modification.
- **LOG-5** Un ajout de produit sans nom, avec un nom fait d'espaces ou de 101 caractères est refusé ; « ` Seachem Prime ` » est enregistré sans ses espaces et avec sa casse ; un produit sans dose ni unité est accepté.
- **LOG-6** Une dose sans unité, une unité sans dose, une unité hors de la liste, une dose de 0, de `100000` ou de `5,555` sont refusées ; `5,5` mL est enregistré comme 5,5 `ml` et affiché « 5,5 mL » en français, « 5.5 mL » en anglais ; « 1 goutte » et « 3 gouttes » sont accordés.
- **LOG-7** Une entrée `note` sans commentaire, ou avec un commentaire fait d'espaces, est refusée ; une entrée `pruning` sans commentaire est acceptée ; un commentaire de 2 001 caractères est refusé.
- **LOG-8** Une date au-delà de 5 minutes dans le futur, une date locale antérieure à la mise en service ou une heure inexistante dans le fuseau de l'utilisateur sont refusées ; une entrée saisie à 18:42:37 est enregistrée à 18:42:00 ; une heure ambiguë (2027-10-31 02:30 à Paris) est enregistrée à 00:30 UTC.
- **LOG-9** Deux entrées au même instant sont acceptées, de catégories différentes comme de la même catégorie, et toutes affichées, la dernière créée d'abord.
- **LOG-10** Créer une entrée ne change ni l'historique des relevés, ni la date du dernier relevé du vivarium.

### Page Journal
- **LOG-11** Le journal affiche les entrées de la plus récente à la plus ancienne, groupées par jour local de l'utilisateur, 20 jours par page, et toutes les entrées d'un jour sont sur la même page même quand le jour en a plus de 20. Une page au-delà de la dernière redirige vers la dernière.
- **LOG-12** Pour un utilisateur en `Europe/Paris`, une entrée stockée à `2026-12-03T23:30Z` apparaît sous le vendredi 4 décembre ; pour un utilisateur en `America/Toronto`, sous le jeudi 3 décembre.
- **LOG-13** Le filtre `?category=water_change` ne renvoie que les changements d'eau, et pagine sur les jours qui en ont ; la page rendue par le serveur a cette catégorie comme choix du filtre. Une catégorie inconnue, ou `water_change` ou `top_off` sur un terrarium, renvoie une liste vide avec « Toutes les catégories » comme choix.
- **LOG-14** Un journal sans entrée affiche l'état vide et « Nouvelle entrée » ; un filtre sans résultat affiche « Aucune entrée de cette catégorie ».
- **LOG-15** Un changement d'eau de 90 L sur un bac de 60 L affiche « 150 % », de 20,7 L « 35 % », de 0,4 L (0,67 %) « < 1 % », de 0,6 L « 1 % » ; après correction du volume du bac à 120 L, le changement de 90 L affiche « 75 % ».
- **LOG-16** Sur un vivarium qui a un membre, chaque entrée affiche le nom de son auteur ; sur un vivarium sans membre, les entrées de l'utilisateur n'en affichent pas, mais celle d'un ancien membre affiche son nom. Après suppression du compte de l'auteur, l'entrée reste et affiche « compte supprimé ».

### Modification et suppression
- **LOG-17** Modifier une entrée `maintenance` en `product` avec un nom de produit enregistre la nouvelle catégorie et ses champs et vide sa tâche ; passer un changement d'eau en `note` vide son volume. Un changement d'eau passé en compensation d'évaporation garde son volume ; une compensation sans volume passée en changement d'eau est refusée. Passer en `note` sans commentaire, ou en `maintenance` sans tâche, est refusé et l'entrée reste inchangée.
- **LOG-18** Un membre modifie l'entrée créée par le propriétaire : l'auteur reste le propriétaire. Un membre crée, modifie et supprime des entrées.
- **LOG-19** Modifier une entrée applique les règles de date de la création quand la date change : futur, mise en service et heure inexistante sont refusés, et l'entrée reste inchangée.
- **LOG-20** Pour un utilisateur en `Europe/Paris`, une entrée stockée à `2027-10-31T01:30Z` (affichée « 02:30 ») et enregistrée sans changer sa date garde son instant. Une entrée dont la date locale, pour celui qui la modifie, précède la mise en service (créée par un membre d'un autre fuseau) est enregistrée si sa date n'est pas changée.
- **LOG-21** Supprimer une entrée la supprime, et seulement elle. Modifier ou supprimer une entrée supprimée entre-temps répond 404.
- **LOG-22** Après modification ou suppression, le journal revient avec le même filtre et la même page ; après la suppression de la seule entrée de la dernière page, avec la page précédente.

### Accès
- **LOG-23** Un utilisateur qui n'est ni propriétaire ni membre reçoit 404 sur toutes les routes du journal ; une entrée d'un autre vivarium désignée dans l'URL répond 404 et n'est ni modifiée ni supprimée.
- **LOG-24** Sur un vivarium archivé, le journal est consultable sans « Nouvelle entrée » ni menu d'entrée ; création, modification et suppression sont refusées avec la notification « bac archivé » et rien n'est modifié. Une écriture envoyée pendant l'archivage, qui attend la fin de l'archivage, est refusée de même.
- **LOG-25** Supprimer le compte d'un propriétaire supprime le journal de ses vivariums ; supprimer celui d'un membre ou d'un ancien membre laisse ses entrées, sans auteur.
- **LOG-26** Déplacer la mise en service après la date locale de la plus ancienne entrée du journal est refusé, avec cette date dans le message ; à cette date, c'est accepté. Avec une mesure plus ancienne que la première entrée, c'est la date de la mesure qui borne. Une modification qui garde la date enregistrée est acceptée.

### Suggestions de produits
- **LOG-27** Les suggestions sont absentes du premier rendu des pages Journal, tableau de bord et graphe, et présentes après le rechargement partiel de cette prop.
- **LOG-28** Les suggestions contiennent les noms des entrées des vivariums dont l'utilisateur est propriétaire ou membre, archivés compris, sans doublon de casse et avec la casse la plus récente, du plus récent au plus ancien, 100 au plus ; elles ne contiennent pas ceux d'un vivarium qu'il ne voit pas, ni d'un vivarium qu'il a quitté.
- **LOG-29** Pour un produit dosé sur ce vivarium, la suggestion porte la dose et l'unité de sa plus récente entrée qui a une dose, même si une entrée plus récente n'en a pas ; pour un produit dosé seulement sur un autre vivarium, l'unité seule ; pour un produit jamais dosé, rien.

### Fenêtre « Ajouter »
- **LOG-30** Le tableau de bord et la page d'un graphe rendus par le serveur ont « Ajouter » comme action principale, la page Journal « Nouvelle entrée » ; aucune des trois sur un vivarium archivé.
- **LOG-31** Une entrée créée depuis le tableau de bord ou un graphe revient au tableau de bord avec la notification ; créée depuis la page Journal (`from=log`), elle revient au journal en page 1, avec le filtre si sa catégorie est celle du filtre, sans filtre sinon.

### Assistants
- **LOG-32** `list_log_entries` renvoie les entrées comme la page (ordre, 20 jours par page, filtre de catégorie), limitées aux jours locaux de `from` à `to`, avec l'instant en UTC et en heure locale, le pourcentage du changement d'eau et le nom de l'auteur (`null` pour un compte supprimé) ; une date mal formée est refusée ; une catégorie inconnue renvoie une liste vide.
- **LOG-33** `create_log_entry` crée une entrée avec l'utilisateur de l'application connectée comme auteur ; une catégorie ou une unité inconnue, `water_change` sur un terrarium, un `occurredAt` avec `Z` et un champ requis par la catégorie manquant (le volume d'un `water_change`) sont refusés avec un message dans la langue de l'utilisateur. Un texte vide vaut un argument absent : un `comment` vide n'est pas enregistré, un `productName` vide sur un changement d'eau n'est pas refusé.
- **LOG-34** `update_log_entry` remplace les arguments fournis et garde les autres ; `dose` sans `doseUnit`, un argument étranger à la catégorie, un `comment` vide et un appel sans argument à modifier sont refusés ; il n'accepte pas de catégorie. Un `entryId` qui n'est pas un UUID, ou d'un autre vivarium, donne « entrée introuvable ».
- **LOG-35** Une application connectée en lecture seule ne voit ni `create_log_entry` ni `update_log_entry` ; aucun outil ne supprime une entrée. Sur un vivarium archivé, `list_log_entries` et `list_log_suggestions` fonctionnent et les deux outils d'écriture sont refusés (« bac archivé »).
- **LOG-36** Les quatre outils du journal renvoient « bac introuvable » pour un vivarium dont l'utilisateur n'est ni propriétaire ni membre, et fonctionnent pour l'application connectée d'un membre.
- **LOG-37** L'écran de consentement décrit les droits `read` et `write` avec le journal, et la section « Applications connectées » du profil le cite, en `fr` et en `en`. Les instructions renvoyées par le serveur MCP mentionnent le journal. Les logs d'un appel d'outil du journal ne contiennent ni commentaire, ni nom de produit, ni tâche, ni volume, ni dose.
- **LOG-43** `update_log_entry` avec `comment: null` efface le commentaire d'une entrée et garde ses autres champs ; sur une note, il est refusé et l'entrée reste inchangée.

### Compensation d'évaporation et tâche
- **LOG-39** Une compensation d'évaporation est acceptée sans volume, et avec un volume de `1,5` L ; le journal l'affiche avec « 1,5 L », sans pourcentage, même sur un bac qui a un volume net. Elle est refusée sur un terrarium, et avec un volume de 0 ou de `1,555`. `create_log_entry` la crée sans `volumeLiters`.
- **LOG-40** Une entrée `maintenance` sans tâche, avec une tâche faite d'espaces ou de 101 caractères est refusée ; avec une tâche et sans commentaire, elle est acceptée et le journal affiche « Rinçage du préfiltre ». Une tâche envoyée avec une autre catégorie est refusée.
- **LOG-41** Les suggestions de tâches sont absentes du premier rendu et présentes après le rechargement partiel de leur prop. Elles contiennent les tâches des entrées des vivariums dont l'utilisateur est propriétaire ou membre, archivés compris, sans doublon de casse et avec la casse la plus récente, de la plus récente à la plus ancienne, 100 au plus ; elles ne contiennent pas celles d'un vivarium qu'il ne voit pas, ni d'un vivarium qu'il a quitté.
- **LOG-42** `list_log_suggestions` renvoie les produits, avec la dose et l'unité préremplies par le formulaire sur ce vivarium, et les tâches ; disponible avec le droit `read`, « bac introuvable » pour un vivarium que l'utilisateur ne voit pas (LOG-36). Il ne renvoie aucun nom d'un vivarium que l'utilisateur ne voit pas ou a quitté. Les descriptions de `create_log_entry` et de `update_log_entry` citent `list_log_suggestions`. `create_log_entry` accepte `task` pour un entretien et le refuse sans ; `update_log_entry` refuse une `task` vide.

### Langues
- **LOG-38** La page Journal rendue pour un utilisateur `en` affiche « Water change » et « New entry » ; un refus de validation est dans la langue de l'utilisateur.
