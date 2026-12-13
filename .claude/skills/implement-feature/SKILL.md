---
name: implement-feature
description: Implémentation d'AquaTracking, de la spec à la PR en brouillon relue. À utiliser pour implémenter une feature, une évolution de spec ou un correctif, et quand l'utilisateur demande de lancer l'implémentation, dans un sous-agent ou non.
---

# Implémenter

Se termine par une PR en brouillon, relue et corrigée, que l'utilisateur teste. **Le merge attend sa demande.**

## 1. Partir de la spec

Lire la spec, les ADR qu'elle cite et lister ses critères d'acceptation. Une feature sans spec, ou une spec qui laisse une question ouverte, se règle d'abord avec l'utilisateur. Un correctif part du comportement attendu par la spec existante.

## 2. Choisir la branche

- **Nouvelle feature** : deux PR, `docs:` pour la spec puis `feat:` pour le code. Tant que la PR `docs:` est ouverte, la branche du code part d'elle et la prend pour base ; une fois fusionnée, partir de `main`.
- **Petite évolution de spec ou correctif** : une seule PR, doc et code ensemble.

Préparer le checkout avec `pnpm install` et `pnpm dev:setup`.

## 3. Écrire le code

Une **feature** part dans un sous-agent, pour que la session garde son contexte pour la relecture. Un **correctif** s'écrit dans la session, de même qu'une feature quand il n'y a pas d'outil de sous-agent. Si les instructions personnelles de l'utilisateur donnent un modèle pour l'implémentation, l'employer.

Chaque tour d'un sous-agent relit tout son contexte : le brief le garde **léger**. Il contient :

- le checkout et la branche ;
- la spec, et seulement les sections des autres docs qui la concernent (une section d'ADR, du modèle de données, de `ui.md`), plutôt que les documents entiers ;
- les décisions prises avec l'utilisateur qui n'y figurent pas ;
- les fichiers des features proches à prendre pour modèle, nommés un par un ;
- la manière de travailler : grouper en un seul tour les lectures et les commandes indépendantes, lire chaque fichier une fois ; pendant le travail, lancer les tests touchés avec `pnpm test --files=…` ; en fin de lot, lancer la suite complète en gardant son code de retour, et ne lire que le résumé et les échecs ;
- la vérification par les tests, `pnpm lint` et `pnpm typecheck` : l'essai dans un navigateur revient au relecteur « Interface » de `review-changes`.

Une feature qui touche le serveur et l'interface part en **deux lots**, chacun dans un sous-agent neuf : d'abord le serveur avec ses tests et les données de démo, plus les `defineProps` des pages nouvelles ou modifiées (un squelette suffit) pour que `pnpm typecheck` passe, le tout commité ; ensuite les pages. Le brief du second lot nomme les routes, transformers et textes livrés par le premier.

Le sous-agent s'arrête à des commits locaux et rend : les critères couverts et leur test, les écarts avec la spec et la doc modifiée en conséquence, ce qu'il n'a pas pu vérifier.

Les données qui manquent pour essayer la feature s'ajoutent à `database/seeders/demo_seeder.ts`. Il ne remplit qu'une base sans utilisateur : s'il a changé, recréer la base de dev avec `node ace migration:fresh --seed`. Elle est vidée : dans le checkout principal, demander d'abord à l'utilisateur.

## 4. Vérifier

Contrôler soi-même la « Définition du fini » d'`AGENTS.md` : lancer `pnpm lint`, `pnpm typecheck` et `pnpm test`, et associer chaque critère de l'étape 1 à un test. Le compte rendu du sous-agent ne suffit pas. Étape finie quand aucun critère n'est sans test, ou que son absence est expliquée (critère à vérifier à la main).

## 5. Ouvrir la PR et la relire

Pousser et ouvrir la PR **en brouillon**, avec le modèle `.github/pull_request_template.md`. Lancer ensuite la skill `review-changes` sur la branche, pousser ses corrections et mettre à jour la description de la PR.

Rendre compte : le lien de la PR, le compte rendu de la relecture, et ce que l'utilisateur doit essayer à la main, avec l'URL du serveur de dev s'il tourne.
