# 03 — Administration : utilisateurs et invitations

## Objectif
Permettre aux administrateurs d'inviter des personnes et de gérer les comptes de l'instance, avec ou sans SMTP.

## User stories
- En tant qu'administrateur, je veux inviter quelqu'un par son email et lui transmettre le lien moi-même si l'instance n'envoie pas d'email.
- En tant qu'administrateur, je veux voir les invitations en attente, les renouveler ou les révoquer.
- En tant qu'administrateur, je veux voir les utilisateurs, nommer d'autres administrateurs, supprimer un compte et générer un lien de réinitialisation de mot de passe.

## Règles métier

### Accès
- Section accessible aux seuls administrateurs (middleware `admin` + policies). Un non-admin reçoit 403.
- Entrée « Administration » en bas de la barre latérale ([ui.md](../ui.md)), visible seulement des administrateurs. Sur mobile, elle est dans le menu `⋯` de l'accueil et dans la feuille « Plus » d'un bac. Dans l'administration, la barre latérale a deux sections, Utilisateurs et Invitations, qui sont des onglets sous le titre sur mobile.
- « Inviter » est l'action principale de l'en-tête des invitations et ouvre le champ email dans une fenêtre. Les actions d'une invitation ou d'un compte sont dans son menu `⋯`.
- Un administrateur ne voit **aucune** donnée de vivarium des autres utilisateurs, seulement leur nombre de vivariums.

### Invitations
- Créer : un email (format email, 254 caractères maximum, comme dans [02](02-auth-profile.md#champs-communs)). Refusé si un utilisateur a déjà cet email. Si une invitation existe déjà pour cet email, elle est renouvelée.
- Après création ou renouvellement, l'interface **affiche le lien** avec un bouton « copier ». C'est le seul moment où le lien est visible : le token n'est stocké que haché.
- Si SMTP est configuré, un email d'invitation est aussi envoyé (dans la langue de l'administrateur).
- Renouveler : nouveau token, expiration repoussée à +7 jours, l'ancien lien ne fonctionne plus. L'administrateur qui renouvelle devient l'invitant (`invited_by_id`) : c'est lui qui a envoyé le lien valable.
- Révoquer : supprime l'invitation, après confirmation.
- Liste : email, invité par, date d'expiration, statut (en attente / expirée).

### Utilisateurs
- Liste : nom affiché, email, administrateur oui/non, invité par (nom de l'invitant, ou « — » si `invited_by_id` est vide : premier administrateur ou invitant supprimé), date d'inscription, dernière activité (« il y a 3 jours »), nombre de vivariums. Le nombre de vivariums est ajouté par [04](04-vivariums.md), qui crée la table `vivariums`.
- Une invitation acceptée n'est pas conservée : l'historique « qui a invité qui, et quand » est porté par l'utilisateur (`invited_by_id` et date d'inscription).
- Nommer ou retirer administrateur. Impossible de retirer le dernier administrateur. Un administrateur ne peut pas se retirer lui-même ses droits. Au moment d'enregistrer, nomination comme retrait, l'administrateur qui agit doit être toujours administrateur : les administrateurs sont verrouillés jusqu'à la fin de la modification, dans le même ordre que pour la suppression d'un compte, puis l'administrateur qui agit est revérifié. S'il a été supprimé ou privé de ses droits entre-temps, la modification est refusée (403), sauf si elle retirerait les droits du dernier administrateur : le refus est alors celui du dernier administrateur (ADM-7).
- Supprimer un compte : confirmation en saisissant l'email du compte (insensible à la casse). Supprime aussi ses vivariums, mesures, notes de relevé ([20](20-activity.md#note-dun-relevé-adr-0018)), entrées du journal de ses vivariums ([13](13-log.md#ajouts-à-la-feature-03)) et photos, fichiers compris ([22](22-gallery.md)), et ses adhésions aux vivariums des autres ; la confirmation avertit quand des vivariums du compte sont partagés (ajouté par [11](11-sharing.md)). Impossible de supprimer son propre compte depuis cette page. Au moment de supprimer, l'administrateur qui supprime doit exister encore et être toujours administrateur (vérifié sous verrou, comme le retrait des droits) : il reste donc au moins un administrateur, même si deux administrateurs se suppriment l'un l'autre au même moment. Sinon, la suppression est refusée (403).
- Générer un lien de réinitialisation pour un utilisateur : même logique que [02](02-auth-profile.md) (1 h, remplace les précédents ; l'administrateur en régénère un s'il a expiré avant d'être utilisé). Le lien est affiché avec « copier » et, si SMTP, est aussi envoyé par email à l'utilisateur, dans sa langue.

## Données
`users` (lecture de `invited_by_id`, `created_at`, `last_seen_at`, nombre de vivariums ; mise à jour de `is_admin` ; suppression), `invitations`, `password_reset_tokens`. Supprimer un compte supprime en cascade ses `vivariums`, `tracked_measures`, `measures`, `log_entries` (celles de ses vivariums), `photos` (celles de ses vivariums, avec leurs fichiers), `remember_me_tokens` et `password_reset_tokens` ; les `invited_by_id` qui le désignaient passent à vide, comme l'`author_id` des entrées du journal et des photos qu'il a créées sur les vivariums des autres.

## Routes et pages
| Méthode | Route | Action | Page |
|---|---|---|---|
| GET | `/admin/users` | `admin/users.index` | `admin/users/index` |
| PUT | `/admin/users/:id/admin` | `admin/users.toggleAdmin` | — |
| DELETE | `/admin/users/:id` | `admin/users.destroy` | — |
| POST | `/admin/users/:id/password-reset` | `admin/users.createPasswordReset` | — |
| GET | `/admin/invitations` | `admin/invitations.index` | `admin/invitations/index` |
| POST | `/admin/invitations` | `admin/invitations.store` | — |
| POST | `/admin/invitations/:id/renew` | `admin/invitations.renew` | — |
| DELETE | `/admin/invitations/:id` | `admin/invitations.destroy` | — |

Le lien généré (invitation ou reset) revient à la page par un flash dédié `generatedLink` (type de lien, email, URL, envoyé par email ou non), affiché dans une fenêtre avec bouton « copier ».

Un refus d'accès (non-admin) répond 403 avec la page `errors/forbidden`, y compris pour les formulaires : Bouncer les redirigerait sinon vers la page précédente.

## Critères d'acceptation
- **ADM-1** Un utilisateur non admin reçoit 403 sur toutes les routes `/admin/*`.
- **ADM-2** Créer une invitation pour un email libre crée l'invitation et affiche un lien qui permet de s'inscrire ([AUTH-5](02-auth-profile.md)).
- **ADM-3** Créer une invitation pour l'email d'un utilisateur existant est refusé.
- **ADM-4** Créer une invitation pour un email déjà invité la renouvelle : l'ancien lien devient invalide. Renouveler une invitation, depuis la liste ou en invitant de nouveau son email, donne un nouveau lien valable 7 jours, invalide l'ancien, et l'administrateur qui renouvelle devient l'invitant, même s'il n'est pas l'auteur de l'invitation.
- **ADM-5** Avec SMTP, créer une invitation envoie un email à l'adresse invitée ; sans SMTP, aucun email n'est envoyé.
- **ADM-6** Révoquer une invitation rend son lien invalide.
- **ADM-7** Retirer les droits du dernier administrateur est refusé ; retirer ses propres droits est refusé. Deux administrateurs qui se retirent l'un l'autre leurs droits au même moment laissent un administrateur : le second retrait est refusé avec le message « il doit rester au moins un administrateur », dans la langue de l'utilisateur.
- **ADM-8** Supprimer un utilisateur supprime ses vivariums, ses mesures et les fichiers de ses photos. Testé en 03 sur le compte et ses tokens ; vivariums et images sont testés par VIV-13 ([04](04-vivariums.md)), mesures suivies par TRK-12 ([05](05-tracked-measures.md)) et mesures par MEA-22 ([06](06-measures.md)).
- **ADM-9** Supprimer son propre compte depuis l'administration est refusé.
- **ADM-10** Générer un lien de réinitialisation affiche un lien utilisable une fois ([AUTH-10](02-auth-profile.md)) et invalide les liens précédents.
- **ADM-11** La page des utilisateurs n'expose ni noms ni contenus de vivariums.
- **ADM-12** Un utilisateur inscrit par invitation affiche le nom de l'administrateur qui l'a invité ; si cet administrateur est supprimé, l'utilisateur reste et affiche « — », comme le premier administrateur.
- **ADM-13** (règle dans [02](02-auth-profile.md)) La dernière activité d'un utilisateur est mise à jour quand il utilise l'application, y compris avec une session restaurée par « se souvenir de moi », et pas plus d'une fois par heure.
- **ADM-14** Un administrateur supprimé ou privé de ses droits entre-temps ne peut plus supprimer de compte (403) ; deux administrateurs qui se suppriment l'un l'autre au même moment laissent un administrateur : une suppression aboutit, l'autre est refusée.
- **ADM-15** Un administrateur privé de ses droits pendant que sa requête attend ne peut plus nommer ni retirer un administrateur (403), et rien n'est modifié.
- **ADM-16** Une invitation pour un email de plus de 254 caractères est refusée avec un message sur le champ, sans invitation créée.
