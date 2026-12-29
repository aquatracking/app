# Glossaire du domaine

Termes utilisés dans les specs, le code et l'interface. Le code est en anglais : chaque terme indique son nom dans le code. Si un terme manque ou devient ambigu, on met ce fichier à jour **avant** d'écrire le code.

## Instance et utilisateurs

**Instance** — Une installation d'AquaTracking (un serveur, une base). Auto-hébergée, elle sert un petit groupe de personnes.

**Utilisateur** (`User`) — Personne qui a un compte sur l'instance. Possède des vivariums. A un prénom, un nom facultatif, un email (identifiant de connexion, non modifiable en 2.0), une langue et un fuseau horaire.

**Administrateur** (`User.isAdmin`) — Utilisateur qui gère l'instance : invitations, comptes. Un administrateur **ne voit pas** les vivariums des autres utilisateurs, sauf ceux dont il est membre, comme tout utilisateur. Il y a toujours au moins un administrateur.

**Installation** (`setup`) — État de l'instance tant qu'aucun utilisateur n'existe. Seul l'écran de création du premier administrateur est accessible.

**Invitation** (`Invitation`) — Lien à usage unique, valable 7 jours, qui permet à une adresse email de créer un compte. C'est le seul moyen d'inscription. L'invitation prouve que l'adresse appartient à la personne : il n'y a pas de vérification d'email.

**Invitant** (`User.invitedBy`) — Administrateur qui a envoyé l'invitation utilisée pour créer le compte : celui qui l'a créée ou, si elle a été renouvelée, celui qui l'a renouvelée en dernier. Les invitations acceptées sont supprimées : c'est l'utilisateur qui garde la trace de qui l'a invité, et sa date d'inscription celle de quand. Vide pour le premier administrateur ou si l'invitant a été supprimé.

**Lien de réinitialisation** (`PasswordResetToken`) — Lien à usage unique, valable 1 heure, qui permet de choisir un nouveau mot de passe. Demandé par l'utilisateur et envoyé par email si l'instance a un SMTP ; un administrateur peut aussi en générer un et le transmettre lui-même, avec ou sans SMTP.

**Se souvenir de moi** (`rememberMe`) — Option de connexion qui garde la session ouverte jusqu'à 1 an sur l'appareil (remember me token d'Adonis).

**App installée** — L'instance ouverte depuis l'écran d'accueil ou le menu des applications, en plein écran (PWA, mode `standalone`). Mêmes pages, mêmes règles et même compte que dans le navigateur : ce n'est pas une autre application. Libellés : « app installée » (fr), « installed app » (en). Pas d'identifiant propre dans le code ([09](features/09-pwa.md)).

**Mise à jour en direct** — Une page ouverte (tableau de bord, graphe, accueil, « À faire », agenda) se met à jour d'elle-même quand un bac qu'elle montre change ailleurs : mesure, entrée du journal, tâche récurrente ou entrée prévue, saisie par un autre membre, un assistant, un capteur ou depuis un autre appareil. La configuration du bac et ses photos n'en font pas partie ([16](features/16-live-updates.md)).

**Page hors ligne** (`offline`) — Page affichée par le service worker quand une page ne peut pas être chargée faute de réseau. Seule page gardée en cache : rien de l'application n'est consultable hors ligne.

**Blocage progressif** — Blocage temporaire des tentatives de connexion après trop d'échecs, dont la durée double à chaque récidive (15 min, 30 min, 1 h… jusqu'à 24 h).

**Dernière activité** (`User.lastSeenAt`) — Moment approximatif (à l'heure près) de la dernière utilisation de l'application par l'utilisateur. Plus fiable qu'une « dernière connexion », car une session « se souvenir de moi » peut durer un an sans nouvelle connexion.

**Langue** (`User.locale`) — `fr` ou `en`. Toujours renseignée : préremplie depuis la langue du navigateur (`Accept-Language`, `en` à défaut) dans les formulaires d'installation et d'inscription, modifiable ensuite dans le profil. Avant connexion (pages de login, d'invitation…), l'interface suit la langue du navigateur.

**Fuseau horaire** (`User.timezone`) — Fuseau dans lequel l'utilisateur voit et saisit les dates et heures. Toujours un **nom de fuseau IANA** (`Europe/Paris`, `America/Toronto`), jamais un décalage fixe (`+01:00`) : le nom porte les règles de changement d'heure (heure d'été / heure d'hiver). Choisi dans la **liste des fuseaux** : `UTC` et une entrée par zone géographique du fichier `zone.tab` de l'IANA, sous le nom qu'il lui donne à une exception près (`America/Coral_Harbour`, voir [spec 02](features/02-auth-profile.md#profil)) : `Asia/Kolkata`, pas `Asia/Calcutta` ; ce nom peut être un lien IANA, comme `Europe/Amsterdam`. Elle est figée dans le code et reconnue par `Intl` comme par PostgreSQL ; les zones à décalage fixe (`Etc/GMT+5`) et les abréviations (`EST`, `CET`) n'en font pas partie. Toujours renseigné : liste avec recherche dans les formulaires d'installation et d'inscription, préremplie avec le fuseau du navigateur (`UTC` si le navigateur n'en donne pas), modifiable ensuite dans le profil. Un nom hors de la liste est refusé partout. Connu aussi hors requête (futurs emails d'alerte).

## Vivariums

**Vivarium** (`Vivarium`) — Tout bac qui héberge du vivant et dont on suit les paramètres. Terme générique du code et du glossaire ; l'interface dit plutôt « bac » en français et « tank » en anglais, ou utilise le type. « Bac » et « tank » sont des **libellés d'interface** seulement : jamais dans le code ni les identifiants. *Remplace « biotope » des versions précédentes, ambigu avec le « bac biotope » de l'aquariophilie.*

**Type de vivarium** (`Vivarium.kind`) — `aquarium`, `terrarium` ou `paludarium` (partie aquatique et partie terrestre). Fixé à la création.

**Type d'eau** (`Vivarium.waterType`) — `fresh` (douce), `brackish` (saumâtre) ou `salt` (mer). Obligatoire pour un aquarium ou un paludarium, absent pour un terrarium.

**Climat** (`Vivarium.climate`) — `tropical` (tropical humide), `desert` (désertique) ou `temperate` (tempéré). Obligatoire pour un terrarium ou un paludarium, absent pour un aquarium.

**Profil** (`Vivarium.profile`, calculé) — Combinaison du type de vivarium, du type d'eau et du climat. Détermine les mesures suivies par défaut. Ce n'est pas une entité : c'est une valeur calculée.

**Mise en service** (`Vivarium.startedOn`) — Date de mise en eau (aquarium, paludarium) ou d'installation (terrarium). Sert à afficher l'âge du bac. Ne peut pas être après la date du jour dans le fuseau de l'utilisateur. Aucun relevé ni aucune entrée du journal ne peut lui être antérieur.

**Archivage** (`Vivarium.archivedAt`) — Un vivarium archivé est un bac démonté ou vendu. Il reste consultable avec tout son historique, mais il est en **lecture seule** : ni modification du vivarium (informations, photo de couverture, cadrage), ni ajout, modification ou suppression de photo, ni relevé ni entrée du journal (création, modification, suppression), ni tâche récurrente ni entrée prévue (création, modification, réalisation, suppression, renoncement), ni changement des mesures suivies. Seule action possible : le désarchiver. Un vivarium non archivé est **en service** (`Vivarium.active` dans le code) : c'est lui qu'affiche la page d'accueil. C'est le seul moyen pour un utilisateur de retirer un vivarium : il n'y a pas de suppression (voir [data-model](data-model.md)).

**Propriétaire** (`Vivarium.userId`) — Utilisateur qui a créé un vivarium. Un vivarium a toujours un et un seul propriétaire ; lui seul en modifie les informations, la photo de couverture, son cadrage et les mesures suivies, l'archive, le désarchive et en gère le partage. Le vivarium est supprimé avec son compte, y compris pour ses membres. Libellés : « propriétaire » (fr), « owner » (en).

**Membre** (`VivariumMember`) — Utilisateur, autre que le propriétaire, avec qui un vivarium est partagé. Il le consulte et en saisit, corrige et supprime les relevés et les entrées du journal, et en gère la routine, les entrées prévues et les photos, comme le propriétaire, sauf choisir, cadrer, retirer, masquer ou supprimer la photo de couverture ; il ne touche pas au reste du vivarium. Le vivarium apparaît sur son accueil parmi les siens, avec le nom du propriétaire. Un membre peut quitter le vivarium à tout moment. Libellés : « membre » (fr), « member » (en).

**Partage** — Fait de donner à d'autres utilisateurs l'accès à un vivarium, et l'ensemble de ses membres. Le propriétaire ajoute un membre par l'email de son compte sur l'instance ; l'accès est immédiat, sans acceptation. Libellés : « partager », « partagé avec », « partagé par » (fr) ; « share », « shared with », « shared by » (en).

**Tableau de bord** (`vivariums.show`) — Page d'un vivarium : en-tête, une tuile par mesure suivie, accès au relevé et aux graphes. Première section d'un vivarium, « Bac » dans la barre du bas sur mobile ([ui.md](ui.md)).

**Réglages** — Section d'un vivarium, en quatre onglets : **général** (`vivariums.edit` : ses informations, sa photo de couverture et l'archivage), paramètres, capteurs et partage. Les deux premiers sont réservés au propriétaire et masqués sur un vivarium archivé ([19](features/19-interface-redesign.md#réglages-04-05-11-12)). Libellés : « réglages », « général » (fr), « settings », « general » (en). Le code garde `edit` : ce n'est pas une entité.

**Tuile** (`Tile`) — Carré du tableau de bord pour une mesure suivie : dernière valeur, ancienneté, variation, plage cible, mini-courbe et, si la mesure suivie en a, état et marque du niveau (à mesurer, périmée), sur une même ligne. Quand la grille n'a qu'une colonne, la tuile est compacte : nom et marques à gauche, mini-courbe au milieu (à partir de 2 mesures), valeur à droite.

**Mini-courbe** (`Tile.sparkline`) — Petite courbe sans axes d'une tuile : les mesures des 30 derniers jours, sur un axe temporel qui couvre toute la plage `30d`, affichée à partir de 2 mesures. Au-delà de 100 mesures (capteur), des moyennes de 12 heures.

**Cuve** (`VivariumTank`) — Le vivarium vu de face, sur l'accueil et le tableau de bord : sa photo de couverture ou, sans elle, le dessin de son type. Sa **forme** est le rapport longueur ÷ hauteur du vivarium, bornée ([21](features/21-tank-shape-and-framing.md#forme-de-la-cuve-context)). C'est un dessin de l'interface : le vivarium lui-même se dit « bac ».

**Schéma des dimensions** (`DimensionsSketch`) — Dessin du bac en perspective, à l'échelle, dans son formulaire : montre quel côté est la longueur, la largeur ou la hauteur ([21](features/21-tank-shape-and-framing.md#schéma-des-dimensions)). Sa **face avant** est le côté longueur × hauteur, celui que montre la cuve. Libellés de cette face : « face avant » (fr) ; « front » (en).

**Mini-cuve** (`VivariumMini`) — Petite représentation d'un vivarium dans une liste ou un menu : sa photo de couverture ou, sans elle, le dessin de son type. Jamais des initiales.

## Mesures

**Type de mesure** (`MeasureType`) — Paramètre mesurable : température, pH, nitrites… Les types forment un **catalogue fixe** défini dans le code ; les utilisateurs ne peuvent pas en créer. Chaque type a un code stable (`temperature`, `ph`, `no2`…), une unité, une précision maximale (nombre de décimales accepté à la saisie) et des bornes de plausibilité. Il a un libellé (« Nitrates (NO₃) ») et un **libellé court** (« NO₃ »), employé là où plusieurs types sont cités sur une ligne ([14](features/14-measure-schedule.md)). L'interface dit « paramètre » (en anglais « parameter ») : c'est un **libellé d'interface**, le code garde `MeasureType` et les règles, données et critères d'acceptation des specs « type de mesure ». Les objectifs et récits utilisateur des specs, écrits du point de vue de l'utilisateur, emploient les libellés d'interface (« paramètre », « bac »).

**Catalogue** (`app/catalog/measure_types.ts`) — La source unique des types de mesure et des mesures suivies par défaut pour chaque profil. Synchronisé en base à chaque déploiement. Aucune entrée n'en est jamais retirée : un type qui ne doit plus être proposé y reste indéfiniment, marqué **retiré** (`retired`), et garde ses règles (bornes, décimales), qu'il ait des mesures ou non. Un code présent en base et absent du catalogue est donc toujours une erreur ([ADR 0005](adr/0005-catalogue-types-de-mesure-fixe.md)).

**Bornes de plausibilité** (`min`, `max` du catalogue) — Valeurs en dehors desquelles une saisie est forcément une erreur (pH hors de 0–14, température hors de −10–60 °C). Elles servent à la validation. Ce ne sont **pas** des plages cibles.

**Échelle minimale** (`minSpan` du catalogue) — Amplitude que l'axe des valeurs d'un graphe ou d'une mini-courbe couvre au moins, centrée sur les valeurs, pour qu'une petite variation ne remplisse pas toute la hauteur. Propre à chaque type de mesure, elle ne dépend pas de `decimals`.

**Mesure suivie** (`TrackedMeasure`) — Type de mesure que l'utilisateur suit sur un vivarium, avec sa position d'affichage. Les mesures suivies déterminent les tuiles du tableau de bord et les champs du formulaire de relevé. Ne plus suivre un type ne supprime pas ses mesures. L'interface dit « paramètre suivi » (« paramètres suivis », en anglais « tracked parameters »), comme pour le type de mesure ; le code garde `TrackedMeasure` et les specs « mesure suivie », hors objectifs et récits utilisateur (voir Type de mesure).

**Mesure** (`Measure`) — Une valeur d'un type de mesure, sur un vivarium, à un instant donné (`measuredAt`). A une source : `manual` (saisie dans un relevé) ou `device` (envoyée par un capteur).

**Relevé** (`reading`) — Action de saisir en une fois plusieurs mesures prises au même moment (un test en bandelette, une série de tests en gouttes). Le formulaire de relevé crée une mesure par valeur remplie, toutes au même instant, tronqué à la minute. Un relevé est identifié par son vivarium et cet instant : saisir la même minute le complète, et « Modifier le relevé » permet de le corriger. Ce n'est **pas** une entité en base : `reading` n'existe que dans les routes, les actions et l'interface. Le **dernier relevé** d'un vivarium ne compte que les relevés, jamais les mesures d'un capteur.

**Note de relevé** (`ReadingNote`) — Texte libre et facultatif sur un relevé : « lecture instable », « mesure tardive ». Une seule par relevé ; elle le suit quand il change de date et disparaît avec lui. Ce n'est **pas** une entrée du journal, et ne se confond pas avec la catégorie « note », qui est une remarque sur le bac ([20](features/20-activity.md#note-dun-relevé), [ADR 0018](adr/0018-note-de-releve-hors-du-journal.md)). Libellés : « note » (fr), « note » (en).

**Capteur** (`Device`) — Appareil (thermomètre, sonde…) qui envoie lui-même des mesures à un vivarium, par exemple depuis Home Assistant. Rattaché à un seul vivarium, il a un nom choisi par le propriétaire et un jeton secret qui l'authentifie. Ne change jamais de vivarium. Seul le propriétaire du vivarium gère ses capteurs ; les membres les voient. L'instant de ses mesures est tronqué à la minute ; un nouvel envoi du même type dans la même minute remplace la valeur, mais n'écrase jamais une mesure saisie dans un relevé, qui à l'inverse remplace la sienne. Ses mesures ne sont pas des relevés : Activité les montre dans son onglet « Capteurs », agrégées par jour. Un capteur est **actif** ou **désactivé** : désactivé, son jeton ne vaut plus rien, mais il reste avec ses mesures, qui continuent de le désigner, et peut être réactivé (avec un nouveau jeton) quand la sonde resert. Seul un capteur sans mesure peut être supprimé. Libellés : « capteur », « désactiver », « désactivé », « réactiver » (fr) ; « sensor », « disable », « disabled », « re-enable » (en). Pas « retiré », réservé aux types de mesure du catalogue, qui ne reviennent jamais.

**Plage cible** (`target`) — Zone de valeurs visée pour une mesure suivie sur un vivarium (ex. 25–26 °C). Bornes min et max facultatives. Ce ne sont pas les bornes de plausibilité. Une seule plage par mesure suivie, sans historique. Libellés : « plage cible » (fr), « target range » (en). *Remplace « seuil ».*

**Limites d'alerte** (`alert`) — Valeurs min et max d'une mesure suivie au-delà desquelles l'état du bac pose problème (ex. 24 et 28 °C). Facultatives, en dehors de la plage cible. Entre la plage cible et les limites d'alerte, la valeur est « à surveiller ». Libellés : « limites d'alerte » (fr), « alert limits » (en).

**Valeurs recommandées** (`recommended`, du catalogue) — Plage cible et limites d'alerte proposées par le catalogue pour un type de mesure et un type d'eau, seulement là où elles ne dépendent pas des espèces (toxiques, chimie de l'eau de mer). Copiées dans la mesure suivie quand elle est créée (création du vivarium ou ajout), puis propres à l'utilisateur : changer le catalogue ne modifie pas les plages déjà enregistrées.

**État** (`TargetStatus`) — Situation de la dernière valeur d'une mesure suivie par rapport à sa plage cible et à ses limites d'alerte, bornes comprises : **dans la cible** (`on_target`), **à surveiller** (`watch`, hors de la plage cible mais dans les limites d'alerte) ou **hors limites** (`alert`, au-delà d'une limite d'alerte). Une borne absente ne limite pas ce côté ; sans aucune borne, la mesure suivie n'a pas d'état. Libellés : « dans la cible », « à surveiller », « hors limites » (fr) ; « on target », « watch », « out of limits » (en). Pour un bac entier, « tout est dans la cible » (fr), « everything on target » (en) ; sans borne, « sans plage cible » (fr), « no target range » (en).

**Rythme** (`TrackedMeasure.measureEveryDays`) — Durée, en jours, au bout de laquelle une mesure suivie est à mesurer de nouveau (« tous les 7 jours »). Propre à chaque mesure suivie et facultatif : le catalogue donne un rythme par défaut pour chaque type de mesure, calé sur un bac rodé, copié dans la mesure suivie à sa création, puis propre à l'utilisateur. C'est le pendant, dans le temps, de la plage cible. Libellés : « à mesurer tous les N jours » (fr), « measure every N days » (en).

**Échéance** (`dueAt`) — Instant auquel une mesure suivie est à mesurer de nouveau : l'instant de sa dernière valeur plus son rythme. Toute mesure la repousse, qu'elle vienne d'un relevé ou d'un capteur.

**Péremption** (`TrackedMeasure.staleAfterDays`) — Durée, en jours, au-delà de laquelle la dernière valeur d'une mesure suivie est trop ancienne pour dire comment va le bac. Facultative, jamais plus courte que le rythme ; valeur par défaut donnée par le catalogue, comme le rythme. C'est le pendant, dans le temps, des limites d'alerte. Elle ne change pas l'**état** de la mesure suivie : une valeur périmée garde le sien. Libellés : « périmée après N jours » (fr), « stale after N days » (en). Ce n'est pas non plus le silence d'un capteur, qui signale un appareil en panne et non un test à refaire.

**Niveau** (`DueStatus`) — Situation d'une mesure suivie par rapport à son rythme et à sa péremption, calculée à l'instant où on la lit : **à mesurer** (`due`, échéance atteinte, ou rythme défini et encore aucune mesure) ou **périmée** (`stale`, péremption de la dernière valeur atteinte ; jamais pour une mesure suivie sans mesure). Sans durée, pas de niveau ; un vivarium archivé n'en a aucun. Distinct de l'**état**, qui compare la valeur à ses plages : une mesure suivie peut avoir les deux. Sans rapport avec le niveau d'eau d'une compensation d'évaporation. Dans l'interface, un niveau est montré par une **marque** : une icône et son libellé, sans les couleurs d'état. Libellés : « à mesurer », « périmée », au pluriel « périmées » (fr) ; « due », « stale » (en).

**Durées par défaut** (`schedule`, du catalogue) — Rythme et péremption proposés par le catalogue pour un type de mesure, calés sur un bac rodé. Copiées dans la mesure suivie quand elle est créée, puis propres à l'utilisateur, comme les valeurs recommandées. Libellés : « durées par défaut » (fr), « default schedule » (en). En anglais, « schedule » désigne le rythme et la péremption ensemble : le dialogue « Plages et rythme » est « Ranges and schedule ».

**À faire** (`todo`) — Ce qui est dû : tâches récurrentes et entrées prévues dues, mesures suivies à mesurer ou périmées. Liste de l'accueil (une ligne par vivarium en service qui a au moins un élément dû), et page d'un vivarium à trois onglets : **agenda**, routine et prévu ([15](features/15-routine.md)). Libellés : « à faire » (fr), « to do » (en).

**Historique** — Ancienne page des relevés d'un vivarium, du plus récent au plus ancien. Remplacée par l'**activité** ([20](features/20-activity.md)) ; on dit « relevés » ou « activité », plus « historique » pour une page ou un onglet.

**Activité** — Page d'un vivarium qui réunit, jour par jour, ses relevés et les entrées de son journal, à la place des anciennes pages Historique et Journal ([20](features/20-activity.md)). Les mesures de capteur n'y sont montrées que dans leur propre onglet, agrégées par jour. Ce n'est pas une entité : relevés et entrées restent distincts ([ADR 0012](adr/0012-journal-distinct-des-mesures.md)). Sans rapport avec la **dernière activité** d'un utilisateur. Libellés : « activité » (fr), « activity » (en).

**Dernière valeur** — Mesure la plus récente d'un type sur un vivarium. Affichée sur les tuiles du tableau de bord.

**Variation** — Écart entre la dernière valeur et la mesure précédente du même type. Pour une dernière valeur de capteur, écart avec la valeur prise entre 48 h et 24 h plus tôt (« sur 24 h »), la précédente datant d'une minute ; sans valeur dans cette fenêtre, pas de variation.

**Plage** (`range`, de graphe) — Fenêtre de temps affichée : `24h`, `7d`, `30d`, `3m`, `6m`, `1y`, `all` (24 heures glissantes, 7 jours, 30 jours, 3 mois, 6 mois, 1 an, tout).

**Agrégation** — Regroupement des mesures d'une plage en intervalles de temps (moyenne, min, max par intervalle) quand elles sont trop nombreuses pour être affichées une à une (`MAX_CHART_POINTS`).

**Intervalle** (`SeriesBin`) — Période d'une série agrégée, de durée fixe (de 1 minute à plusieurs jours), avec la moyenne, le minimum, le maximum et le nombre de ses mesures. Un intervalle d'un jour ou plus est compté en jours locaux.

## Journal

**Journal** (`log`) — Ensemble des entrées datées d'un vivarium : ce qui lui a été fait ou lui est arrivé, en dehors des mesures. Affiché dans l'**activité** ([20](features/20-activity.md)) ; le journal reste le nom de l'ensemble des entrées.

**Entrée du journal** (`LogEntry`) — Un fait daté du journal, d'une seule catégorie, avec les champs propres à sa catégorie et un commentaire (requis pour une note). Datée d'un instant à la minute près ; plusieurs entrées peuvent partager le même instant (un dimanche d'entretien = un changement d'eau, un entretien et un ajout de produit). Peut avoir des **photos jointes**. Garde son **auteur**, l'utilisateur qui l'a créée, même quand un autre la modifie. Libellés : « journal », « entrée », « nouvelle entrée » (fr) ; « log », « entry », « new entry » (en). Pas « événement », réservé aux événements techniques. Ce n'est **pas** une mesure : une mesure décrit l'état du bac, une entrée ce qui lui a été fait ([ADR 0012](adr/0012-journal-distinct-des-mesures.md)).

**Catégorie** (`LogEntry.category`) — Nature d'une entrée du journal, tirée d'une liste fixe définie dans le code : changement d'eau (`water_change`, « water change »), compensation d'évaporation (`top_off`, « top-off » : de l'eau ajoutée sans en retirer, pour revenir au niveau habituel ; ce n'est pas un changement d'eau), ajout de produit (`product`, « product dosing »), entretien (`maintenance`, « maintenance »), taille (`pruning`, « pruning » : couper les plantes, pas les dimensions du bac), note (`note`, « note »), habitants (`inhabitants`, « inhabitants » : un mouvement d'un habitant, [17](features/17-population.md)). Certaines ne valent pas pour tous les types de vivarium (ni changement d'eau ni compensation d'évaporation dans un terrarium). Ce n'est pas le **catalogue**, qui désigne les types de mesure.

**Auteur** (`LogEntry.authorId`) — Utilisateur qui a créé une entrée du journal, directement ou par un assistant. Ne change jamais, même quand un autre la modifie. Affiché sur un vivarium partagé, et sur l'entrée d'un autre que celui qui regarde (ancien membre). Vide quand son compte est supprimé : l'entrée reste. Libellés : « auteur », « compte supprimé » (fr) ; « author », « deleted account » (en).

**Tâche** (`LogEntry.task`) — Ce qui a été fait lors d'un entretien, en quelques mots (« Rinçage du préfiltre »). Texte libre ; les tâches déjà saisies sont proposées à la saisie, comme les produits. Ce n'est pas une entité, ni une **tâche récurrente** : celle-ci reconnaît les entrées qui la réalisent par un lien, pas par leur texte. Libellés : « tâche » (fr), « task » (en).

**Commentaire** (`LogEntry.comment`) — Texte libre d'une entrée du journal. Facultatif, sauf pour une note, dont il est le contenu. Libellés : « commentaire » (fr), « comment » (en).

**Produit** (`LogEntry.productName`) — Nom libre de ce qui est ajouté au bac dans une entrée « ajout de produit » (engrais, conditionneur, médicament…), avec une **dose** et une **unité** facultatives, tirée d'une liste fixe. Ce n'est pas une entité : les noms déjà saisis sont seulement proposés à la saisie. Libellés : « produit », « dose » (fr) ; « product », « dose » (en).

## Photos

**Photo** (`Photo`) — Image d'un vivarium envoyée par un utilisateur, son **auteur**, avec sa **date de prise de vue** (un jour, sans heure) et, si on veut, une légende ([22](features/22-gallery.md)). Un vivarium en a autant qu'on veut. Libellés : « photo » (fr), « photo » (en). Pas « illustration », qui désigne le dessin du type affiché quand un vivarium n'a pas de photo de couverture. `image` ne désigne que le fichier.

**Photo jointe** (`Photo.logEntryId`) — Photo liée à une entrée du journal du même vivarium, envoyée pour elle ([23](features/23-log-photos.md)). Hors de la galerie par défaut ; sa date est le jour de l'entrée et la suit. Une entrée en a 10 au plus. Libellés : « photo jointe », « jointe à » (fr) ; « attached photo », « attached to » (en). On dit « joindre » une photo à une entrée ; « ajouter à la galerie » est un autre geste.

**Galerie** (`gallery`) — Photos d'un vivarium choisies pour être regardées, et non toutes ses photos. Être dans la galerie est un choix, photo par photo, modifiable à tout moment : oui pour une photo ajoutée depuis Photos, non par défaut pour une photo jointe à une entrée. Libellés : « galerie » (fr), « gallery » (en). La section du vivarium s'appelle « Photos ».

**Masquée** (`hidden`) — Se dit d'une photo hors de la galerie : retirée sans être supprimée, ou jointe à une entrée sans y avoir été mise. Tous ceux qui voient le vivarium la retrouvent dans l'onglet « Masquées ». Libellés : « masquée », « masquer », « remettre dans la galerie », « ajouter à la galerie » pour une photo jointe (fr) ; « hidden », « hide », « put back in gallery », « add to gallery » (en). Ce n'est pas « archiver », réservé au vivarium.

**Photo de couverture** (`cover`) — Photo de la galerie qui représente le vivarium dans sa cuve et sa mini-cuve, choisie par le propriétaire. Un vivarium en a une au plus ; en changer ne supprime pas la précédente. Libellés : « photo de couverture », « couverture » (fr) ; « cover photo », « cover » (en).

**Cadrage** (`framing`) — Partie d'une photo visible dans la cuve et la mini-cuve quand elle est la couverture, choisie par le propriétaire ([21](features/21-tank-shape-and-framing.md)). C'est un réglage d'affichage, propre à chaque photo et modifiable : la photo reste entière. Libellés : « cadrage », « cadrer » (fr) ; « framing », « adjust framing » (en).

**Recoupage** (`crop`) — Coupe d'une photo avant son envoi, pour de bon : ce qui est retiré n'est pas gardé ([22](features/22-gallery.md#recouper)). À ne pas confondre avec le cadrage. Pas « recadrer », trop proche de « cadrer ». Libellés : « recouper » (fr), « crop » (en).

## Routine

**Routine** — Ensemble des tâches récurrentes d'un vivarium ([15](features/15-routine.md)). Libellé seulement, pas une entité. Libellés : « routine » (fr), « routine » (en).

**Tâche récurrente** (`RecurringTask`) — Action à refaire régulièrement sur un vivarium (« changer 15 L chaque dimanche »), décrite par un **modèle** et une **récurrence**. Elle ne se consomme pas : chaque **réalisation** crée une entrée du journal qui lui est **liée** (`LogEntry.recurringTaskId`), et seule une entrée liée la fait avancer, jamais une entrée qui lui ressemble ([ADR 0013](adr/0013-routine-lien-explicite-recurrence-structuree.md)). Sa catégorie ne change jamais. Ce n'est ni une **tâche** (texte d'un entretien), ni une entrée prévue (qui disparaît une fois réalisée). Libellés : « tâche » (fr), « task » (en), là où le contexte de la routine lève l'ambiguïté.

**Entrée prévue** (`PlannedEntry`) — Entrée du journal qui n'a pas encore eu lieu, décrite par un **modèle** et une **date** facultative (« entretien de la pompe samedi »). Sans date, c'est une intention ; avec, une échéance. La **réaliser** (par « fait », ou en la choisissant dans le formulaire d'une nouvelle entrée du journal) crée l'entrée du journal et supprime la prévision, sans lien entre les deux ; y **renoncer** la supprime sans trace, puisque rien ne s'est passé dans le bac. Une arrivée d'habitants prévue en est un cas, catégorie « habitants », qui peut laisser un reste (**arrivée partielle**) ; l'installation d'un matériel prévu en sera un autre. Libellés : « entrée prévue », « prévu », « prévoir », « renoncer » (fr) ; « planned entry », « planned », « plan », « drop » (en).

**Modèle** — Ce qu'une tâche récurrente ou une entrée prévue produira : une catégorie du journal, ses champs et un commentaire, tous facultatifs sauf la catégorie et le commentaire d'une note. Ce qui manque se saisit à la réalisation. Son **titre** est calculé (« Changement d'eau · 15 L », « Rinçage du préfiltre »). Les consignes n'en font pas partie. Pas un libellé d'interface.

**Consignes** (`RecurringTask.instructions`, `PlannedEntry.instructions`) — Texte libre facultatif d'une tâche récurrente ou d'une entrée prévue, qui dit comment la faire (dose, moment, précautions). Affichées sur la tâche et dans la fenêtre de réalisation, **jamais copiées** dans l'entrée du journal, au contraire du commentaire du modèle, qui préremplit celui de l'entrée. Libellés : « consignes » (fr), « instructions » (en).

**Récurrence** (`RecurringTask.frequency`…) — Rythme calendaire d'une tâche récurrente : tous les N jours, toutes les N semaines certains jours, ou tous les N mois un jour du mois ou un rang de jour de semaine (« le premier samedi »). Ses dates sont des dates locales, sans heure, entre la date de début et la date de fin. À ne pas confondre avec le **rythme** d'une mesure suivie, une durée en jours. Libellés : « régulièrement », « une fois » (fr) ; « regularly », « once » (en).

**Date de début**, **date de fin** (`RecurringTask.startsOn`, `endsOn`) — Période d'une tâche récurrente : ses dates s'alignent sur la date de début, aujourd'hui par défaut, et s'arrêtent à la date de fin, facultative. Libellés : « à partir du », « jusqu'au » (fr) ; « from », « until » (en).

**Terminée** — Tâche récurrente dont la date de fin est passée, ou qui n'a plus de date avant sa fin. Elle n'a plus d'échéance, même si sa dernière date a été manquée, et reste dans la routine jusqu'à sa suppression. Libellés : « terminée » (fr), « ended » (en).

**Échéance d'une tâche** (`dueOn`) — Date à laquelle une tâche récurrente ou une entrée prévue est à faire : pour une tâche, la date de la récurrence qui suit celle que la dernière entrée liée a faite (la plus proche de cette entrée, en comptant celle qui aurait précédé le début), ou la première date à partir du début si cette entrée lui est antérieure ; pour une entrée prévue, sa date. Une date, comparée dans le fuseau de celui qui regarde, quand l'**échéance** d'une mesure suivie est un instant. Les échéances manquées ne s'accumulent pas.

**Marque d'échéance** — Situation d'une tâche ou d'une prévision datée par rapport à son échéance : **à venir** (`upcoming`), **aujourd'hui** (`today`) ou **en retard** (`overdue`, de N jours). Aujourd'hui ou en retard, elle est **due**. Distincte du **niveau** d'une mesure suivie. À venir, elle n'a pas de libellé : la date se lit sur la ligne. Libellés : « aujourd'hui », « en retard de N jours » (fr) ; « today », « N days overdue » (en) ; en étiquette, « retard N j » (fr), « N d overdue » (en).

**Agenda** — Onglet de la page « À faire » d'un vivarium, et page globale qui fait de même pour tous les vivariums en service de l'utilisateur (`/agenda`) : ce qui est dû, puis les entrées prévues, les tâches récurrentes à leur prochaine échéance, leurs **projections** et les échéances des mesures suivies : les 7 prochains jours en entier, puis seulement la prochaine date de chaque chose, sans limite ([refonte](features/19-interface-redesign.md#onglet--agenda-)), et enfin les entrées prévues sans date. Le passé n'y est pas : c'est le journal. Libellés : « agenda » (fr), « agenda » (en).

**Projection** — Occurrence future d'une tâche récurrente, après sa prochaine échéance, calculée pour l'agenda et jamais stockée. Elle ne se fait pas : seule la prochaine échéance se fait. Le mot n'est pas dans l'interface : une icône de répétition a pour libellé ([refonte](features/19-interface-redesign.md#lignes)) « reviendra, si la précédente est faite » (fr), « will come back, if the previous one is done » (en).

**Réalisation** — Fait de saisir l'entrée du journal d'une tâche récurrente ou d'une entrée prévue, préremplie par son modèle. Libellé : « fait » (fr), « done » (en).

## Population

**Habitant** (`Inhabitant`) — Groupe d'individus d'une même espèce, animale (**faune**) ou végétale (**flore**), présent dans un vivarium : un banc de 12 néons, une touffe de mousse, ou un seul individu qu'on nomme (« Rex ») ; un individu est un groupe de 1 ([17](features/17-population.md)). Plusieurs habitants d'un bac peuvent avoir la même espèce. Sa **fiche** : espèce, nom scientifique et nom facultatifs, faune ou flore (fixé à la création), compté ou non. Son **nom affiché** est son nom, sinon son espèce, unique dans le bac. Il se crée avec sa première entrée : une arrivée, une naissance (des alevins suivis à part, sans lien avec leurs parents) ou un comptage pour des individus déjà présents ; ou avec une arrivée ou naissance prévue, et il est alors un **habitant prévu**. Il n'a pas d'auteur : il appartient au bac. Libellés : « habitant », « faune », « flore » (fr) ; « inhabitant », « fauna », « flora » (en).

**Nombre** — Nombre d'individus d'un habitant, calculé à chaque lecture depuis ses entrées « habitants » du journal, jamais stocké, jamais négatif ([ADR 0015](adr/0015-population-calculee-depuis-le-journal.md)) : un comptage le remplace, une arrivée ou une naissance l'augmente, une mort ou un retrait le diminue. Le **nombre après** une entrée tient compte d'elle et de celles qui la précèdent ; le nombre actuel est celui après la dernière. Libellés : « nombre » (fr), « count » (en).

**Non compté** (`Inhabitant.counted`) — Habitant dont on ne suit qu'une estimation (colonie de crevettes, guppys, plantes), affichée « ≈ N » : ses naissances et ses morts peuvent ne pas avoir de nombre, et chaque comptage recale l'estimation. Libellés : « non compté » (fr), « not counted » (en).

**Population** — Ensemble des habitants actuels d'un vivarium, ceux dont le nombre est supérieur à 0. Section d'un vivarium. Libellés : « population » (fr), « population » (en).

**Habitant prévu** — Habitant qui n'est pas encore dans le bac : il n'a aucune entrée du journal, et au moins une **arrivée** ou **naissance prévue** (une entrée prévue « habitants ») le désigne ([18](features/18-planned-inhabitants.md), [ADR 0016](adr/0016-habitant-prevu-fiche-des-la-prevision.md)). Sa fiche existe dès la prévision, mais il n'est ni dans la population ni parmi les anciens habitants. Sa première entrée, d'ordinaire la réalisation de sa prévision, le rend actuel ; renoncer à sa dernière prévision supprime sa fiche. Libellés : « prévu », « pas encore arrivé », « pas encore né » (fr) ; « planned », « not arrived yet », « not born yet » (en).

**Arrivée partielle** — Réalisation d'une arrivée prévue avec moins d'individus que son nombre : la prévision reste, avec la différence pour nombre et la même date (10 prévus, 6 arrivés : 4 restent prévus). Seulement pour une arrivée ; une naissance prévue n'a jamais de reste. Libellé : « N restent prévus » (fr), « N still planned » (en).

**Ancien habitant** — Habitant dont le nombre actuel est 0, ou qui n'a aucune entrée sans être prévu. Il quitte la population mais reste consultable avec ses entrées ; une nouvelle arrivée, une naissance ou un comptage non nul le fait revenir. Son **départ** est l'instant où son nombre est tombé à 0 pour la dernière fois. Libellés : « ancien habitant », « parti le » (fr) ; « former inhabitant », « left on » (en).

**Espèce** (`Inhabitant.species`, `scientificName`) — Nom courant de l'espèce d'un habitant, saisi librement, avec un nom scientifique facultatif. Les espèces déjà saisies sont proposées à la saisie, comme les produits. Ce n'est pas une entité : aucun catalogue d'espèces n'est consulté. Libellés : « espèce », « nom scientifique » (fr) ; « species », « scientific name » (en).

**Mouvement** (`LogEntry.movement`) — Ce que décrit une entrée de la catégorie « habitants » pour un seul habitant : **arrivée** (`arrival`), **naissance** (`birth`, faune seulement), **mort** (`death`), **retrait** (`removal`) ou **comptage** (`census`), avec un nombre (`quantity`). Un retrait sans nombre, pour tout habitant, retire tout le groupe. Libellés : « arrivée », « naissance », « mort », « retrait », « comptage » (fr) ; « arrival », « birth », « death », « removal », « count » (en).

**Comptage** (`census`) — Mouvement qui constate le nombre d'individus d'un habitant et remplace le nombre calculé. L'**écart** avec le nombre d'avant est affiché pour un habitant compté ; ce n'est ni une mort ni une naissance, mais le constat de ce qu'on n'a pas vu (naissances inaperçues, disparitions, cause inconnue). Libellés : « comptage », « écart » (fr) ; « count », « difference » (en).

**Évolution** — Courbe en escalier du nombre d'un habitant au fil de ses entrées, calculée comme lui à chaque lecture. Une estimation pour un habitant non compté ([19](features/19-interface-redesign.md)). Libellés : « évolution », « estimation » (fr) ; « over time », « estimate » (en).

**Synthèse** — Totaux des entrées d'un habitant, par mouvement, avec la somme signée des écarts de ses comptages et la date du dernier. Calculée, jamais stockée. Libellés : « présents au départ », « arrivés », « nés ici », « morts », « retirés », « écarts de comptage », « dernier comptage » (fr) ; « present at start », « arrived », « born here », « died », « removed », « count differences », « last count » (en).

## Assistants

**Assistant** — IA (Claude, ChatGPT…) qui consulte les vivariums d'un utilisateur (les siens et ceux dont il est membre), saisit des relevés et tient le journal en son nom, avec ses droits, au travers d'une application connectée. **Libellé d'interface et de spec** seulement : ce n'est pas une entité. Un assistant ne supprime jamais rien : ni relevé, ni mesure, ni entrée du journal.

**Serveur MCP** (`/mcp`) — Point d'accès de l'instance auquel un assistant se branche. Terme technique : employé dans les specs, et dans l'interface seulement là où l'on explique comment brancher un assistant.

**Application connectée** (`ConnectedApp`) — Autorisation qu'un utilisateur a donnée à un client d'assistant (claude.ai, chatgpt.com…) d'accéder à ses vivariums. Une seule par utilisateur et par client : se reconnecter la remplace. Porte des droits d'accès, une date de création et une dernière utilisation ; expire après 90 jours sans usage ; l'utilisateur peut la révoquer. Un administrateur ne voit pas celles des autres utilisateurs. Libellés : « application connectée » (fr), « connected app » (en).

**Droits d'accès** (`ConnectedApp.scopes`) — `read` (lire vivariums, dernières valeurs, relevés, séries, journal, routine, entrées prévues, population et photos, masquées comprises) ou `read` et `write` (en plus, créer un relevé, une entrée du journal, une tâche récurrente, une entrée prévue ou un habitant, modifier chacun sans rien en retirer, sauf effacer un commentaire, des consignes, ou le nom scientifique ou le nom d'un habitant, et, sur les vivariums dont l'utilisateur est propriétaire, régler les plages cibles, les limites d'alerte, le rythme et la péremption). Valent pour tous les vivariums de l'utilisateur, ceux dont il est propriétaire comme ceux dont il est membre, archivés compris en lecture. Libellés : « lecture seule », « lecture et saisie » (fr) ; « read only », « read and write » (en).

## Mise à jour en direct

**Changement** — Écriture qui modifie les mesures, le journal (population comprise) ou la routine d'un vivarium, quelle que soit son origine (interface, assistant, capteur), une fois sa transaction validée ([16](features/16-live-updates.md)). Une écriture qui ne change rien n'en est pas un. La configuration du bac (mesures suivies, plages, partage, capteurs) et ses photos, même jointes à une entrée, n'en sont pas non plus. Terme technique, jamais affiché.

**Sujet** (`topic`) — Ce qu'un changement touche : `measures`, `log` ou `routine`. Une page ne recharge que les données de ses sujets.

**Signal** — Message envoyé sur le canal d'un utilisateur (`users/<id>`) pour un changement d'un vivarium qu'il voit : l'identifiant du vivarium et le sujet, rien d'autre ([ADR 0014](adr/0014-events-metier-signal-sans-donnees.md)). Terme technique, jamais affiché : la page qui le reçoit recharge ses données sans rien signaler à l'écran.

## Feuille de route

Termes réservés aux features prévues dans la [feuille de route](vision.md#feuille-de-route), à ne pas utiliser dans le code avant la feature qui les introduit :

**En projet** — État d'un vivarium en cours de conception, avant sa mise en service : pas encore de date de mise en service, aucun relevé possible. Il devient **en service** quand on renseigne cette date. Cycle de vie : en projet → en service → archivé. Libellés : « en projet » (fr), « in design » (en). Contredit pour l'instant la règle « un vivarium non archivé est en service » et la date de mise en service obligatoire : à revoir avec la feature qui l'introduit.

**Mesure calculée** — Type de mesure dérivé d'autres mesures, calculé à la lecture.

**Méthode** (`Measure.method`) — Façon dont une mesure manuelle a été prise : bandelette (`strip`), test en gouttes ou réactif (`reagent`), appareil électronique (`meter`). Facultative ; une mesure suivie peut avoir une méthode par défaut. Une mesure de capteur n'en a pas : sa source suffit.

**Matériel** (`Equipment`) — Équipement d'un vivarium (filtre, éclairage, chauffage…), désigné par son modèle. Ses entretiens sont des entrées du journal. Une installation prévue est une **entrée prévue**, comme une arrivée d'habitants.

**Capteur silencieux** — Capteur actif qui n'a rien envoyé depuis plus longtemps que son délai. Signale une panne d'appareil ; ce n'est pas une mesure suivie à mesurer.

**Conseiller** (`Advisor`) — IA intégrée à l'instance qui analyse d'elle-même les données d'un vivarium et donne des conseils. Lecture seule. Facultatif, désactivé par défaut pour chaque utilisateur. À ne pas confondre avec un **assistant**, IA externe branchée par une application connectée. Libellés : « conseiller » (fr), « advisor » (en).

**Bilan** (`Review`) — Avis daté produit périodiquement par le conseiller sur un vivarium, conservé et consultable. Ce n'est pas une entrée du journal : le journal contient des faits, le bilan un avis. Libellés : « bilan » (fr), « review » (en).

**Fournisseur d'IA** (`AiProvider`) — Service d'IA, local ou en ligne, que l'administrateur configure pour l'instance. Sans fournisseur, pas de conseiller.
