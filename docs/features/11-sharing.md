# 11 — Partage d'un vivarium

> La [refonte de l'interface](19-interface-redesign.md) a fait de la page « Partage » un onglet des Réglages. Cette page décrit ce qui est en place.

## Objectif
Permettre à plusieurs utilisateurs de l'instance d'entretenir le même bac, par exemple deux personnes d'un foyer : le propriétaire partage son bac avec d'autres utilisateurs, qui en deviennent **membres** et y saisissent leurs relevés.

## User stories
- En tant que propriétaire, je veux partager mon bac avec une personne qui a un compte sur l'instance, pour qu'elle puisse noter ses relevés.
- En tant que membre, je veux voir les bacs partagés avec moi sur l'accueil, parmi les miens, et savoir à qui ils appartiennent.
- En tant que membre, je veux saisir, corriger et supprimer des relevés sur un bac partagé, comme sur les miens.
- En tant que propriétaire, je veux voir avec qui mon bac est partagé et retirer un membre.
- En tant que membre, je veux pouvoir quitter un bac partagé avec moi.

## Règles métier

### Propriétaire et membres ([CONTEXT](../CONTEXT.md#vivariums))
- Un vivarium a toujours un seul **propriétaire** (`vivariums.user_id`), qui l'a créé. Il n'y a pas de transfert de propriété.
- Le propriétaire peut le partager avec d'autres utilisateurs, ses **membres**. Il n'y a qu'un rôle de membre : pas de membre en lecture seule.
- Un utilisateur qui n'est ni propriétaire ni membre d'un vivarium n'y a aucun accès, administrateur compris.

### Ce que chacun peut faire
| Action | Propriétaire | Membre |
|---|---|---|
| Consulter : tableau de bord, Activité, graphes, photos | oui | oui |
| Photos : ajout, modification de la date et de la légende, masquage et suppression ([22](22-gallery.md#qui-peut-faire-quoi-11)) | oui | oui |
| Photo de couverture : choix, retrait, masquage et suppression ; sa date et sa légende suivent la ligne précédente | oui | non |
| Relevés : saisie, correction, suppression ([06](06-measures.md)) | oui | oui |
| Journal (dans Activité) : consultation, création, modification, suppression ([13](13-log.md)), photos jointes à une entrée ([23](23-log-photos.md#qui-peut-faire-quoi-11)) | oui | oui |
| Routine et entrées prévues : consultation, création, modification, réalisation, suppression, renoncement ([15](15-routine.md#qui-peut-faire-quoi)) | oui | oui |
| Population : consultation, création d'un habitant, modification de sa fiche, mouvements ([17](17-population.md#qui-peut-faire-quoi)) | oui | oui |
| Population : suppression d'un habitant | oui | non |
| Habitants prévus : prévision, réalisation, renoncement, y compris celui qui supprime la fiche d'un habitant prévu ([18](18-planned-inhabitants.md#qui-peut-faire-quoi)) | oui | oui |
| Voir la page « Partage » | oui | oui |
| Modifier le vivarium (formulaire, cadrage) | oui | non |
| Mesures suivies : page, ajout, retrait, ordre ([05](05-tracked-measures.md)), plage cible et limites d'alerte ([10](10-target-ranges.md)), rythme et péremption ([14](14-measure-schedule.md)) | oui | non |
| Archiver, désarchiver | oui | non |
| Ajouter ou retirer un membre | oui | non |
| Capteurs : voir, supprimer leurs mesures / les gérer ([12](12-sensors.md#ce-que-chacun-peut-faire)) | oui / oui | oui / non |
| Quitter le vivarium | non | oui |

- Toute route passe par `VivariumPolicy` ([architecture](../architecture.md)) :
  - un utilisateur qui n'est ni propriétaire ni membre reçoit **404**, comme pour un vivarium qui n'existe pas : son existence n'est pas révélée ;
  - un membre qui tente une action du propriétaire est **refusé** (refus 403 de la policy) avec la notification « Réservé au propriétaire du bac » sur la page précédente, comme un changement sur un bac archivé : envoi de formulaire comme ouverture d'une page (modification, mesures suivies, leurs plages cibles, leur rythme et leur péremption). Rien n'est modifié. Les boutons et les liens de ces actions sont masqués pour un membre ;
  - sur un vivarium archivé, le refus d'une action est celui du bac archivé ([04](04-vivariums.md)), sauf pour une action réservée au propriétaire tentée par un membre : le refus « réservé au propriétaire » passe avant. Masquer ou supprimer une photo, ouvert aux membres, est refusé comme bac archivé, même pour la couverture.
- L'action de la policy qui autorise les relevés est distincte de celle qui autorise la modification du vivarium : la première est ouverte aux membres, la seconde réservée au propriétaire.
- L'appartenance est vérifiée à chaque requête, par une requête sur `vivarium_members` (jamais une par vivarium d'une liste). Une requête autorisée avant le retrait d'un membre peut aboutir pendant ce retrait : le retrait ne vaut que pour les requêtes suivantes.

### Ajouter un membre
- Le propriétaire saisit l'**email** d'un compte de l'instance, comparé sans tenir compte de la casse (les emails sont stockés en minuscules). L'accès est **immédiat** : pas d'acceptation et pas d'email envoyé.
- Refusé, avec un message sur le champ et sans rien créer :
  - email sans compte sur l'instance : « Aucun compte avec cet email ». Le message révèle qu'une adresse n'a pas de compte : accepté sur une instance qui sert un petit groupe ([vision](../vision.md)). Une personne sans compte passe d'abord par une invitation d'administrateur ([03](03-admin.md)) ;
  - email du propriétaire ;
  - email d'un membre déjà présent. Si deux ajouts simultanés du même email se croisent, un seul aboutit ; l'autre, que le contrôle du champ n'a pas pu voir, est refusé avec le même message en notification (contrainte d'unicité).
- Pas de limite au nombre de membres. Un administrateur s'ajoute comme n'importe quel utilisateur.
- Impossible sur un vivarium archivé. Un ajout envoyé pendant l'archivage est refusé de même : sa transaction verrouille le bac en lecture et revérifie qu'il n'est pas archivé, comme un relevé ([06](06-measures.md)).

### Retirer un membre, quitter
- Le propriétaire retire un membre depuis la page « Partage », après confirmation. Un membre quitte le vivarium depuis la même page, après confirmation, et revient sur l'accueil.
- Possible aussi sur un vivarium archivé : retirer un accès ne modifie pas le bac, et permet de le couper sur un bac vendu sans le désarchiver.
- Le retrait supprime l'adhésion seule : les relevés saisis par le membre restent sur le vivarium (une mesure ne garde pas son auteur), comme ses entrées du journal, qui gardent le leur ([13](13-log.md#auteur)).
- Le propriétaire ne peut pas quitter son vivarium : il est refusé avec une notification qui l'invite à l'archiver.

### Page « Partage » (`/vivariums/:id/members`)
- Accessible au propriétaire et aux membres, par l'onglet « Partage » des Réglages ([04](04-vivariums.md#navigation-adr-0009-adr-0017)).
- Liste le propriétaire, marqué comme tel, puis les membres du plus ancien au plus récent, chacun avec son nom affiché (prénom et nom) et la date à laquelle il est devenu membre (« membre depuis le … », dans le fuseau de l'utilisateur qui regarde).
- L'email de chaque membre n'est envoyé à la page **que pour le propriétaire**. Un membre voit les noms, pas les emails.
- Pour le propriétaire : « Partager », dans la section des membres, qui ouvre le champ email dans une fenêtre (masqué sur un vivarium archivé), et un bouton « Retirer » sur chaque membre. Pour un membre : « Quitter ce bac », dernière section de la page. Retirer et quitter sont confirmés.
- Sans membre, le propriétaire voit une explication : les membres saisissent et corrigent les relevés et tiennent le journal, et seul lui modifie le bac.

### Accueil et en-tête
- L'accueil liste les vivariums en service dont l'utilisateur est propriétaire **ou membre**, mêlés et triés par nom ([04](04-vivariums.md)). « Archivés » fait de même pour les vivariums archivés.
- Une carte d'un vivarium partagé avec l'utilisateur porte « Partagé par » et le nom du propriétaire. Une carte d'un vivarium que l'utilisateur partage porte « Partagé avec N personnes », y compris en ligne compacte ([19](19-interface-redesign.md#accueil-04-14-15)). Les deux se calculent dans la requête de la liste, sans requête par vivarium.
- L'en-tête du tableau de bord porte les mêmes mentions. Pour un membre, les onglets « Général » et « Paramètres » des Réglages et « Désarchiver » sont masqués. Sur la page graphe, « Plages » (« Plages et rythme » depuis la [14](14-measure-schedule.md)) est masqué de même ([10](10-target-ranges.md)).

### Dates et fuseaux
- Chacun voit les dates et heures dans son propre fuseau ([CONTEXT](../CONTEXT.md#instance-et-utilisateurs)) : un relevé saisi par un membre apparaît à la même heure absolue pour tous.
- Un relevé est validé dans le fuseau de celui qui le saisit (pas dans le futur, pas avant la mise en service), comme aujourd'hui ([06](06-measures.md)). La date de mise en service n'est modifiée que par le propriétaire, dans son fuseau.

### Assistants ([08](08-mcp.md))
- L'application connectée d'un membre accède aux vivariums partagés avec lui comme aux siens, dans la limite de ses droits d'accès : lecture, et saisie et correction de relevés et d'entrées du journal ([13](13-log.md#assistants-08)), création et modification des tâches récurrentes et des entrées prévues ([15](15-routine.md#assistants-08)) avec `write`. `set_target_range` lui est refusé avec le message « Réservé au propriétaire du bac », comme les plages cibles dans l'application ([10](10-target-ranges.md)).
- `list_vivariums` et `get_vivarium` indiquent pour chaque vivarium si l'utilisateur en est le propriétaire et, sinon, le nom du propriétaire.
- Aucun outil ne gère le partage : ajouter ou retirer un membre ne se fait que dans l'interface.

### Ajouts à la feature 03
- Supprimer le compte d'un membre supprime ses adhésions : les vivariums restent à leur propriétaire. Les photos qu'il y a ajoutées restent aussi, sans auteur ([22](22-gallery.md)).
- Supprimer le compte d'un propriétaire supprime ses vivariums, pour leurs membres aussi. La confirmation de suppression l'indique quand des vivariums du compte sont partagés : « N bacs de ce compte sont partagés avec d'autres utilisateurs et seront supprimés pour eux aussi ». Ce nombre est calculé dans la requête de la liste des utilisateurs, sans aucune autre donnée de vivarium (ADM-11).
- Le nombre de vivariums de la liste des utilisateurs reste celui des vivariums dont il est propriétaire.

## Données
`vivarium_members` (création, lecture, suppression) ([data-model](../data-model.md#vivarium_members)) ; `vivariums` (lecture, relu sous verrou partagé dans la transaction d'un ajout pour revérifier `archived_at`) ; `users` (recherche par email, nom affiché).

## Routes et pages
| Méthode | Route | Action | Page |
|---|---|---|---|
| GET | `/vivariums/:id/members` | `vivarium_members.index` | `vivarium_members/index` |
| POST | `/vivariums/:id/members` | `vivarium_members.store` | — |
| DELETE | `/vivariums/:id/members/:memberId` | `vivarium_members.destroy` | — |
| DELETE | `/vivariums/:id/membership` | `vivarium_members.leave` | — (redirige vers l'accueil) |

`:memberId` est l'identifiant de la ligne de `vivarium_members`, contraint au format UUID. Un `:memberId` qui n'est pas un membre de ce vivarium répond 404.

## Critères d'acceptation
- **SHR-1** Le propriétaire qui ajoute l'email d'un compte (en majuscules ou minuscules) en fait un membre : le vivarium apparaît sur l'accueil du membre avec « Partagé par » et le nom du propriétaire, et le membre consulte son tableau de bord, son Activité, ses graphes et ses photos.
- **SHR-2** Ajouter un email sans compte, l'email du propriétaire ou celui d'un membre déjà présent est refusé avec un message sur le champ, dans la langue de l'utilisateur, et ne crée aucun membre.
- **SHR-3** Deux ajouts simultanés du même email créent un seul membre ; l'autre ajout est refusé avec la notification « membre déjà présent ».
- **SHR-4** Un utilisateur qui n'est ni propriétaire ni membre, administrateur compris, reçoit 404 sur toutes les routes du vivarium, page « Partage » et routes des membres comprises.
- **SHR-5** Un membre crée, modifie et supprime un relevé du vivarium.
- **SHR-6** Un membre qui envoie une modification du vivarium, un choix de couverture, un retour au dessin, un changement des mesures suivies (ajout, retrait, ordre, plage cible, rythme, péremption), un archivage, un désarchivage, un ajout ou un retrait de membre, ou qui ouvre la page de modification ou celle des mesures suivies, est renvoyé sur la page précédente avec la notification « Réservé au propriétaire du bac », et rien n'est modifié. Le tableau de bord ne lui montre ni « Modifier », ni « Archiver », ni « Paramètres suivis », et la page graphe ne lui montre pas « Plages et rythme ».
- **SHR-7** La page « Partage » rendue par le serveur (SSR) liste le propriétaire et les membres avec leur nom et leur date d'entrée ; elle contient les emails des membres pour le propriétaire, et aucun email pour un membre.
- **SHR-8** Le propriétaire qui retire un membre lui coupe l'accès : ses requêtes suivantes sur le vivarium répondent 404, et les relevés qu'il a saisis restent. Retirer un identifiant qui n'est pas un membre de ce vivarium répond 404 et ne supprime rien.
- **SHR-9** Un membre qui quitte le vivarium est renvoyé sur l'accueil, où le vivarium n'apparaît plus, et n'y a plus accès. Le propriétaire qui tente de quitter son vivarium est refusé avec une notification, et reste propriétaire.
- **SHR-10** Sur un vivarium archivé, un membre le voit dans « Archivés » et le consulte ; ses relevés sont refusés avec la notification « bac archivé » ; un ajout de membre est refusé ; retirer un membre et quitter sont acceptés.
- **SHR-11** Un ajout de membre envoyé pendant l'archivage du vivarium, qui attend la fin de l'archivage, est refusé avec la notification « bac archivé », et aucun membre n'est créé.
- **SHR-12** Sur l'accueil, la carte d'un vivarium partagé par l'utilisateur porte « Partagé avec N personnes » ; celle d'un vivarium partagé avec lui porte « Partagé par » et le nom du propriétaire ; un vivarium non partagé ne porte aucune mention.
- **SHR-13** Supprimer le compte d'un membre supprime son adhésion et laisse le vivarium à son propriétaire. Supprimer le compte du propriétaire supprime le vivarium et ses membres. La liste des utilisateurs de l'administration donne, pour chaque compte, le nombre de ses vivariums partagés, affiché dans la confirmation de suppression.
- **SHR-14** L'application connectée d'un membre : `list_vivariums` renvoie les vivariums partagés avec lui, avec le nom du propriétaire, et ses propres vivariums marqués comme les siens ; `get_vivarium`, `list_readings` et `get_series` fonctionnent sur un vivarium partagé ; avec `write`, `create_reading` et `update_reading` aussi, mais `set_target_range` est refusé (« Réservé au propriétaire du bac ») sans rien modifier. Après son retrait, ces outils renvoient « bac introuvable ».
- **SHR-15** Un relevé saisi le 15 janvier à 18:00 par un membre en `America/Toronto` est enregistré à `23:00Z` et apparaît à 00:00 le lendemain dans Activité du propriétaire en `Europe/Paris`.
