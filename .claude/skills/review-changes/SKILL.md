---
name: review-changes
description: Relecture d'AquaTracking par des sous-agents, avec retours contestés et corrections. À utiliser pour relire une spec, une branche, une PR ou un correctif, et quand l'utilisateur demande de lancer une review ou des agents de review.
---

# Relire des changements

Les critères de relecture sont dans la section « Relecture » d'`AGENTS.md`. Cette skill décrit la procédure : qui relit quoi, comment trier, quand s'arrêter.

## 1. Cadrer

- **Diff** : celui que l'utilisateur désigne, sinon la branche depuis sa base (`git diff <base>...HEAD`, la base d'une PR empilée étant la branche de la PR du dessous) et les changements non commités. Un diff vide arrête la relecture.
- **Références** : la spec de la feature, les ADR qu'elle cite, et l'intention de l'utilisateur quand il n'y a pas de spec.
- **Angles** : un seul relecteur généraliste pour un petit correctif (un seul sujet, ni spec ni migration). Sinon un relecteur par angle qui a un objet dans ce diff.

| Diff | Angle | Ce que le relecteur cherche |
|---|---|---|
| Spec | Logique métier | Règles contradictoires, cas courants non décrits, exemples chiffrés faux, critères non testables |
| Spec | Cohérence | Écarts avec les autres specs, les ADR, le glossaire, le modèle de données et `ui.md` |
| Spec | Faisabilité | Affirmations sur le code ou sur les bibliothèques, vérifiées dans le code et dans `node_modules` |
| Code | Spec et tests | Chaque critère, un par un : implémenté, et testé par un test qui échouerait sans le code |
| Code | Serveur | Droits, bac archivé, validation, transactions et concurrence, fuseaux, outils MCP |
| Code | Données et performance | Migrations et `down`, contraintes, requêtes en boucle, code mort |
| Code | Interface | Rendu SSR et hydratation, mobile et desktop, textes fr et en, règles de `ui.md` |

## 2. Lancer les relecteurs

En parallèle, en un seul passage. Si les instructions personnelles de l'utilisateur donnent un modèle pour la relecture, l'employer. Chaque brief contient :

- le dépôt, la commande du diff, les références à lire, en commençant par la section « Relecture » d'`AGENTS.md` ;
- l'angle du relecteur, avec les points précis de ce diff à vérifier ;
- **lecture seule** : le checkout reste tel quel, les fichiers d'essai vont hors du dépôt ;
- **qui lance les tests** : le relecteur « Spec et tests » (ou le généraliste) est le seul à lancer `pnpm test`, car les relecteurs partagent la même base de test ;
- **le rendu** : 10 retours au plus, seulement ceux qui changent un comportement, une garantie ou une règle du projet. Pour chacun : gravité, `fichier:ligne`, scénario concret qui échoue, règle concernée. « Rien d'important » est une réponse valable.

**Essai dans un navigateur**, quand le diff change une page : démarrer `pnpm dev:lan` s'il ne tourne pas déjà, et donner au relecteur « Interface » l'URL réseau et le compte de démo. Il ouvre chaque page modifiée en largeur de téléphone et de bureau, par cette URL (HTTP hors localhost, où certaines API du navigateur manquent), et observe le chargement, les interactions et la console. Il travaille sur un bac qu'il crée, car l'utilisateur peut tester en même temps. S'il n'a pas de navigateur, la session fait cet essai elle-même.

Étape finie quand tous les relecteurs ont répondu. Jusque-là, le code relu ne bouge pas.

## 3. Réfuter

Pour chaque retour, ouvrir le code ou la doc cités et tenter de **réfuter** : le scénario se produit-il vraiment ? est-il déjà traité ailleurs ? la règle dit-elle bien cela ? un utilisateur le rencontrera-t-il ? La gravité annoncée ne compte pas, seul le scénario compte.

Classer chaque retour, sans exception :

- **À corriger** : le scénario tient et la correction est évidente (bug, écart avec la spec, critère sans test).
- **À décider** : il tient, mais la réponse change une règle métier, le périmètre ou l'interface.
- **Écarté** : réfuté, cas tordu, ou gain inférieur à la complexité ajoutée. Noter la raison en une ligne.

## 4. Corriger

Corriger tout ce qui est « à corriger », avec un test qui échouait avant pour un bug, et la doc dans le même commit. Puis `pnpm lint`, `pnpm typecheck` et `pnpm test`.

## 5. Relire les corrections

Un second et dernier passage, s'il y a eu des corrections : **un seul relecteur**, sur le diff des corrections seulement, qui cherche surtout les régressions. Réfuter et corriger de la même façon, puis **s'arrêter** : ce qui reste va dans le compte rendu. Un passage de plus se fait à la demande de l'utilisateur.

## 6. Rendre compte

Un résumé court :

- **corrigé** : une ligne par point ;
- **écarté** : les retours que le relecteur jugeait graves, avec la raison ;
- **non vérifié** : ce qui n'a pas pu l'être (navigateur, CI, relecteur en échec).

Puis une question par point « à décider », avec l'outil de questions interactives s'il existe. L'utilisateur n'a pas lu le code : partir de ce qu'il **voit** dans l'application, donner un exemple concret (un bac, une date, un geste), les options et une recommandation. Les noms de fichiers et de fonctions restent hors de la question.
