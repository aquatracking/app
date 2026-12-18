# 0014 — Mise à jour en direct : events métier internes et signal sans données

- **Statut** : acceptée (2026-12), amendée par la [18](../features/18-planned-inhabitants.md#ajouts-à-la-feature-16) : un event par sujet touché

## Contexte
La mise à jour en direct ([16](../features/16-live-updates.md)) rafraîchit une page ouverte quand son bac change ailleurs : un capteur envoie une mesure, un autre membre ou un assistant saisit quelque chose, ou l'utilisateur agit depuis un autre appareil. Quatre questions sont difficiles à défaire, parce que d'autres features s'appuieront sur la réponse.

1. **Qui sait qu'un bac a changé.** Les écritures passent par les services (relevé, capteur, journal, routine), appelés par les contrôleurs, les outils MCP et l'API des capteurs. D'autres features de la [feuille de route](../vision.md#suivi) auront besoin de la même information.
2. **Ce qui part vers le navigateur.** Une page affiche des données calculées par le serveur (tuiles, séries agrégées, niveaux, échéances), transformées puis mises dans le fuseau de l'utilisateur.
3. **À qui s'adresse le signal.** Les droits sur un bac évoluent pendant qu'une page est ouverte : un membre peut être retiré, un bac peut être partagé ou créé.
4. **Comment les processus se parlent.** Transmit garde ses abonnés en mémoire. Avec plusieurs processus, il faut un transport, et Transmit n'en fournit que deux : Redis et MQTT.

## Décision
- **Events métier** de l'emitter d'Adonis (`node ace make:event`, `make:listener`, `start/events.ts`), un par type de changement (`ReadingRecorded`, `DeviceMeasuresReceived`, `LogEntryCorrected`, `PlannedEntryDropped`…).
  - Les **services** les émettent **après la validation** de leur transaction.
  - Une écriture émet un seul event par sujet, quel que soit le nombre de lignes touchées. Une écriture qui touche deux sujets en émet deux, un par sujet : prévoir un habitant, renoncer à la prévision qui supprime sa fiche ([18](../features/18-planned-inhabitants.md#ajouts-à-la-feature-16)).
  - L'event ne porte que le vivarium. Une feature qui aura besoin de plus l'ajoutera.
  - L'échec d'un listener est journalisé (`emitter.onError`) et ne fait jamais échouer l'écriture.
- Un **listener** traduit chaque event en **signal** Transmit. Il le diffuse sur le canal `users/<id>` de chaque utilisateur qui voit le bac au moment de l'émission, propriétaire et membres, qu'il lit en une seule requête. Le signal ne porte que le vivarium et le sujet (`measures`, `log`, `routine`), **jamais de données**.
- Chaque onglet s'abonne à son seul canal utilisateur. La page qui reçoit un signal **recharge ses props** par un rechargement partiel d'Inertia (`router.reload({ only })`). Le serveur recalcule alors avec les mêmes contrôleurs, policies et transformers qu'au chargement.
- **Pas de transport** entre processus : une instance tourne en un seul processus.

## Alternatives écartées
- **Hooks de modèles Lucid** (`afterSave`, `afterDelete`) : rien à écrire dans les services, mais trois défauts.
  - Ils se déclenchent dans la transaction, avant sa validation. Une page rechargerait avant que la donnée soit visible, ou pour une écriture finalement annulée.
  - Ils se déclenchent une fois par ligne : cinq events pour un relevé de cinq mesures.
  - Ils ne se déclenchent pas du tout pour les requêtes en masse (suppression d'une période de capteur, `ON CONFLICT`).
- **Broadcast Transmit directement dans les services** : moins de fichiers, mais le domaine dépendrait du transport, et une future feature qui voudrait réagir à un changement devrait retoucher chaque service.
- **Un event générique `VivariumChanged { topic }`** : moins de classes, mais il ne dit pas ce qui s'est passé.
- **Un canal par vivarium** (`vivariums/<id>`, abonnement autorisé par `VivariumPolicy`) :
  - un membre retiré continue de recevoir les signaux jusqu'à son prochain chargement ;
  - une page ne suit pas un bac créé ou partagé après son chargement ;
  - l'accueil doit faire un abonnement par bac, chacun vérifié par la policy ;
  - le refus d'abonnement répond 400, une exception à la règle du 404 sur les routes d'un vivarium.

  Le canal par utilisateur coûte une requête par event (propriétaire et membres) et oblige le signal à porter l'identifiant du vivarium.
- **Pousser les données dans le signal** (nouvelle valeur, tuile recalculée) : on économise une requête, mais il faut dupliquer quelque chose. Soit le calcul des tuiles, des niveaux et du fuseau côté client. Soit les transformers dans le listener, qui ignore le fuseau et la langue de chaque destinataire. Tout ce qui est poussé devrait en plus être autorisé une seconde fois.
- **Transport Redis ou MQTT** : il permettrait plusieurs processus, mais ajouterait une dépendance que la [vision](../vision.md#principes) refuse (« pas de dépendance obligatoire au-delà de PostgreSQL »), pour un besoin qu'une instance auto-hébergée n'a pas.
- **Transport `LISTEN/NOTIFY` de PostgreSQL**, écrit pour Transmit : il respecterait la vision, mais c'est du code d'infrastructure à maintenir hors du framework pour un seul processus qui n'en a pas besoin. C'est la piste à suivre si plusieurs processus deviennent nécessaires.
- **Rafraîchissement périodique** (polling d'Inertia) : aucune infrastructure, mais chaque onglet ouvert recalculerait ses tuiles et ses séries toutes les N secondes, même quand rien ne change.

## Conséquences
- Toute nouvelle écriture d'un changement, dans un service existant ou une feature future, doit émettre son event : sinon les pages ouvertes ne la voient pas. Une écriture faite hors d'un service (migration, console) n'émet rien, et c'est voulu.
- Chaque signal coûte un rechargement partiel par onglet visible qui suit ce bac. Un capteur peut envoyer jusqu'à 60 fois par minute ([12](../features/12-sensors.md#limitation-de-débit)), et le nombre de capteurs n'est pas limité. Le pire cas est donc d'environ un rechargement toutes les 2 secondes par onglet visible, la durée de regroupement côté client. Les onglets cachés ferment leur flux et ne coûtent rien.
- Plusieurs processus de l'application qui écrivent des changements demanderont un transport Transmit, et cette ADR sera alors remplacée.
- Le reverse proxy doit laisser passer le flux sans le retenir ([déploiement](../deployment.md#mise-à-jour-en-direct)).
