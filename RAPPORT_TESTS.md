# Rapport de tests — SmartFleet

Ce rapport suit la recette module par module. Chaque pull request ajoute sa
section : ce qui a été testé, les résultats, les anomalies corrigées et celles
qui restent ouvertes. La synthèse finale, juste en dessous, fait le bilan de la
mission.

Référence fonctionnelle : cahier des charges *SmartFleet GenieSelect
LocaConnecté* (désigné ci-dessous « CDC »).

## Synthèse finale

Bilan au 29 décembre 2026, modules 10 à 12 compris. Les sections par module,
plus bas, donnent le détail de chaque essai.

### En bref

- Les sept modules de la fiche de mission sont livrés en sept pull requests
  chaînées (#1 à #7) ; ce rapport arrive avec la #8. Le versionnement du
  schéma, demandé ensuite, forme le module 8 (#9) ; les comptes et la sécurité
  avant ouverture, le module 9 (#10). Les points restés ouverts face au cahier
  des charges sont traités par les modules 10 à 12, sur la branche
  `claude/finalisation-cdc`, sans PR à ce jour. Rien n'est encore relu ni
  fusionné.
- **105 anomalies corrigées**, chacune vérifiée après correction par un test
  automatisé ou par la recette. Les plus graves :
  - double réservation d'un engin possible sous accès simultanés (S1) ;
  - interface opérateur vide, quelle que soit sa mission (C10) ;
  - dépenses jamais enregistrées (D1) ;
  - injection de code possible dans l'impression des rapports (P1) ;
  - mise à jour de la version en ligne qui aurait cassé trois fonctions (I15) ;
  - mots de passe du jeu d'essai proposés en un clic sur l'écran de connexion
    en ligne, et inscription ouverte à tous (K4, K5).
- **Tests automatisés** : 80 → 300 côté API, 23 → 142 côté interface, tous
  réussis. La suite de l'API passe aussi sur PostgreSQL 16, le moteur de la
  production, et 4 de ses tests y vérifient les migrations à chaque exécution
  (Docker requis).
- **Déploiement** : la pile Docker est vérifiée de bout en bout sur ce poste.
  La version en ligne (API sur Render, interface sur Vercel) sert encore
  `main` de septembre : elle recevra tous les modules à la fusion.
- **Avant une mise en service réelle** : après la fusion, appliquer sur la base
  en ligne la procédure des comptes de démonstration (O34, DEPLOIEMENT.md) et
  y organiser la sauvegarde de la base Neon (O30).

### Fiche de mission

| Point de la fiche | État | Détail |
|---|---|---|
| Terminer le module Flotte | Fait : fiche complète des engins internes et externes, modification, retrait du parc, remise au parc, suppression | Module 1, PR #1 |
| Terminer le module Contrôles | Fait : checklist au départ et au retour, enregistrée et contrôlée par le serveur ; compteurs vérifiés | Module 2, PR #2 |
| Terminer le module Dépenses | Fait : saisie rattachée à l'engin et à la mission, coût réel (pleins + dépenses) face au budget | Module 4, PR #4 |
| Terminer le module Rapports | Fait : coûts par engin, par chantier et par période ; exports CSV et PDF protégés contre l'injection | Module 5, PR #5 |
| Brancher les écrans sur le backend | Fait : plus aucune donnée fictive. Revue finale : les 38 adresses d'API appelées par l'interface existent toutes côté serveur | Tous les modules |
| Corriger les incohérences front/back | Fait, au fil des modules : champs perdus en route (F2), checklist jamais envoyée (C1), refus du serveur affichés comme des succès (C3), engin absent des pleins (D7), assistant de réservation contredit par le serveur (S6), détails d'erreur perdus (S12) | Tous les modules |
| Vérifier les 4 rôles | Fait : Admin, Chef de projet, Opérateur, DG en consultation seule. La matrice des droits est testée sur 52 routes (48 au module 3) | Module 3, PR #3 |
| Vérifier le moteur anti-surbooking | Fait : 8 réservations simultanées du même engin donnent 1 mission et 7 refus, sur H2 comme sur PostgreSQL. Habilitations et indisponibilités contrôlées, écran Planning | Module 6, PR #6 |
| Vérifier l'interface mobile opérateur | Fait : mission en cours affichée d'abord, horaires réels, formulaires ouverts seulement quand l'étape le permet ; recette sur écran de téléphone (375 × 812) | Module 6, PR #6 |
| Tests fonctionnels, d'intégration, de régression | Fait : recette manuelle par rôle à chaque module ; tests d'intégration de l'API (application complète, sécurité comprise) ; suites complètes rejouées à chaque module | Sections « Tests automatisés » |
| Vérifier le déploiement Docker | Fait : PostgreSQL, API et nginx ; sauvegarde et restauration, redémarrage automatique, mise à jour, mise à jour d'une base déjà en service | Module 7, PR #7 |

### Livrables

| Livrable | État |
|---|---|
| PR revues | 10 PR ouvertes, chacune construite sur la précédente. Aucune relecture humaine à ce jour ; seul le robot Vercel a commenté, en construisant un aperçu de chaque PR (accès réservé aux membres du projet Vercel) |
| RAPPORT_TESTS.md | Complet : cette synthèse et une section par module |
| Version déployée | Pile Docker vérifiée sur ce poste (module 7). En ligne : l'API Render répond (après environ 60 s de réveil, formule gratuite), mais l'API et l'interface Vercel servent `main` de septembre, sans les neuf modules |

### Fusionner les PR

1. Relire puis fusionner dans l'ordre : #1 dans `main`, puis #2, et ainsi de
   suite jusqu'à #10.
2. Fusionner par « Create a merge commit ». « Squash » et « Rebase » recréent
   les commits : la PR suivante, qui contient encore les originaux, afficherait
   en double les changements déjà fusionnés.
3. Supprimer la branche après chaque fusion : GitHub reporte alors la PR
   suivante sur `main`.
4. Render et Vercel redéploient `main` à chaque fusion. Entre la #1 et la #7,
   la version en ligne n'aurait pas encore la correction I15 : la
   modification d'un engin y échouerait. Fusionner la série d'un trait, ou
   suspendre le déploiement automatique de Render le temps des fusions.
5. Sauvegarder la base en ligne avant la première fusion. Après la fusion de
   la #10, le journal de Render doit montrer que Flyway a inscrit la base en
   version 0 puis appliqué les migrations 1 et 2 ; la branche
   `claude/finalisation-cdc`, à fusionner ensuite, ajoute les 3 et 4
   (DEPLOIEMENT.md, « Points connus »).
6. Appliquer ensuite la procédure des comptes de démonstration (DEPLOIEMENT.md,
   « Une base créée avec le jeu de départ ») : le journal de Render nomme les
   comptes encore ouverts avec leur mot de passe public.

### Couverture du cahier des charges (phase 1)

| CDC | État |
|---|---|
| §5.1 Parc et engins | Couvert : fiche interne et externe, contrat de location, statuts, vue calendrier par engin (Planning) |
| §5.2 Conducteurs et opérateurs | Couvert : fiche, habilitations par catégorie d'engin, vérifiées par le serveur |
| §5.3 Missions et affectations | Couvert, annulation et réaffectation comprises (module 10) |
| §5.4 Départs, retours et compteurs | Couvert : compteurs, carburant, checklist, écart calculé |
| §5.5 Carburant et dépenses | Couvert : consommation en L/100 km et en L/h, coût réel face au budget ; date et compteur du plein, saisie par l'opérateur (module 11) |
| §5.6 Tableau de bord et alertes | Couvert : vue direction, alertes de retard, de maintenance, d'immobilisation et de fin de location (module 12), coûts par engin, chantier et période |
| §7.1 Hébergement et sauvegardes | Hébergement en place ; sauvegarde quotidienne automatique avec Docker (module 12) ; reste à organiser pour la base en ligne (O30) |
| §7.2 Sécurité et accès | Comptes individuels, créés par l'administrateur (inscription libre fermée) ; quatre profils au lieu de trois, décidé avec le client ; désactivation des comptes, changement et réinitialisation des mots de passe ; sessions de 12 heures en base ; connexion suspendue après 5 échecs ; en-têtes de sécurité sur Vercel comme sur nginx ; HTTPS fourni par Render et Vercel |
| §10 Livrables | Guide d'utilisation livré (GUIDE_UTILISATION.md) ; application en ligne à mettre à jour (fusion) |

### Points ouverts

Levés pendant la mission : O1, O2, O3, O4 (décision : quatre rôles), O5, O8,
O14, O15, O16, O22, O24 au module 8, O11, O26, O34 (partie code) au module 9,
et O6, O7, O12, O13, O17, O19, O21, O28, O29, O31, O32, O33, O35 et O30
(pour Docker) aux modules 10 à 12.

Points de la revue finale, tels que relevés au module 9 (O31, O32 et O33 sont
levés depuis) :

| # | Point | Suite prévue |
|---|---|---|
| O31 | `auditStore` : journal tenu dans le navigateur, rempli à chaque étape de mission, jamais affiché ni envoyé au serveur, qui tient le vrai journal | À retirer |
| O32 | `DOCUMENTATION.html` décrit l'état d'avant la mission : trois rôles, routes `/api/login`, `/departure` et `/arrival` qui n'existent pas | À retirer ou réécrire à partir du README et de DEPLOIEMENT.md |
| O33 | Aucun guide d'utilisation, livrable prévu par le CDC (§10) | À rédiger pour la formation des utilisateurs |
| O34 | `render.yaml` laisse `SEED_ENABLED=true` et les mots de passe du jeu d'essai sont publics (README, DEPLOIEMENT.md). La base en ligne, créée avec ce réglage, contient très probablement ces comptes ; non vérifié, pour ne pas s'y connecter | Code livré au module 9 (`SEED_ENABLED=false`, comptes exposés signalés) ; reste la procédure sur la base en ligne après la fusion |

Tous les points encore ouverts, par priorité :

| Priorité | Points |
|---|---|
| Avant d'ouvrir l'application aux utilisateurs | **O34** appliquer sur la base en ligne la procédure des comptes de démonstration ; **O30** organiser la sauvegarde de la base Neon ; **O37** limiter la CSP de Vercel à l'adresse de l'API ; **O25** HTTPS, seulement pour un serveur à soi |
| Fonctionnel, à planifier | **O36** mot de passe oublié sans courriel ; **O23** réservation à la journée |
| Technique, sans urgence | **O9** changement d'API de départ et de retour ; **O10** compte DG du jeu d'essai ; **O18** export CSV du serveur inutilisé ; **O20** numérotation des missions |

### Chiffres par module

| Module | PR | Anomalies corrigées | Tests API | Tests interface |
|---|---|---|---|---|
| 1 Flotte | #1 | 8 (F1-F8) | 80 → 112 | 23 → 37 |
| 2 Contrôles | #2 | 12 (C1-C12) | 112 → 129 | 37 → 52 |
| 3 Rôles | #3 | 8 (R1-R8) | 129 → 175 | 52 → 59 |
| 4 Dépenses | #4 | 9 (D1-D9) | 175 → 185 | 59 → 73 |
| 5 Rapports | #5 | 8 (P1-P8) | 185 → 190 | 73 → 87 |
| 6 Anti-surbooking et mobile | #6 | 13 (S1-S13) | 190 → 206 | 87 → 98 |
| 7 Déploiement | #7 | 16 (I1-I16) | 206 → 212 | 98 → 99 |
| 8 Schéma versionné | #9 | 2 (M1-M2) | 212 → 212 | 99 |
| 9 Comptes et sécurité | #10 | 13 (K1-K13) | 212 → 241 | 99 → 111 |
| 10 Annulation et réaffectation | — | 5 (A1-A5) | 241 → 253 | 111 → 115 |
| 11 Frais de terrain | — | 6 (E1-E6) | 253 → 263 | 115 → 122 |
| 12 Alertes, exploitation, documentation | — | 5 (T1-T5) | 263 → 266 | 122 |
| 13 Documents des engins (phase 2) | — | — | 266 → 278 | 122 → 126 |
| 14 Doublons, incidents, entretiens, locations (phase 2) | — | — | 278 → 300 | 126 → 134 |
| 15 Rapport de clôture et saisie hors connexion | — | — | 300 | 134 → 142 |
| **Total** | | **105** | **300 réussis** | **142 réussis** |

---

## Environnement de test

| Élément | Version / réglage |
|---|---|
| Poste | Windows 11 Pro |
| Backend | Java 21.0.11, Spring Boot 4.1, H2 en mode MySQL |
| Frontend | Node 24.14, npm 11.9, Vite 5, Vitest 1.6 |
| Base de recette | base H2 jetable, créée pour la recette puis supprimée |
| Docker | absent jusqu'au module 6 ; Docker Desktop 4.102 (moteur 29.10) à partir du module 7 |
| PostgreSQL | 16, en conteneur jetable, à partir du module 7 |

Comptes utilisés : comptes de démonstration du jeu d'essai (administrateur,
chef de projet, opérateur, et direction générale à partir du module 3). Au
module 9, aussi des comptes créés pour la recette sur une base sans jeu
d'essai.

---

## Module 1 — Flotte (branche `feat/flotte-gestion-engins`)

### Ce qui a été livré

- Fiche engin complète selon le CDC §5.1 : code, immatriculation, type, marque,
  modèle, année, site, état, compteurs à l'entrée (km, heures moteur, carburant).
- Engins loués (externes) : prestataire, référence et période du contrat, tarif
  à la journée ou à l'heure, prise en charge du carburant et de l'entretien.
- Modification de la fiche. Les compteurs et le statut n'y sont pas modifiables :
  ils n'avancent qu'avec les départs et retours de mission.
- **Retrait du parc** au lieu d'une suppression : l'engin sort des listes, des
  affectations et des alertes, mais ses missions, contrôles et coûts restent
  rattachés à lui pour les rapports. Il peut être remis au parc.
- Suppression définitive réservée à l'administrateur, et seulement pour une fiche
  sans aucun historique (création par erreur).
- Alerte « fin de location proche » 15 jours avant l'échéance, et « location
  échue » au-delà (CDC §5.6).
- Chaque action est inscrite au journal d'audit.

### Règles métier vérifiées

| Règle | Réponse attendue |
|---|---|
| Code ou immatriculation déjà utilisés (casse et espaces ignorés) | 409, le message nomme l'engin en conflit |
| Engin externe sans prestataire | 400 |
| Fin de location avant le début | 400 |
| Tarif sans unité | 400 |
| Année au-delà de l'an prochain | 400 |
| Changement de type d'un engin engagé sur une mission | 409 |
| Retrait d'un engin avec une mission ouverte ou un passage atelier en cours | 409 |
| Compteur de sortie inférieur au compteur actuel | 400 |
| Affectation d'un engin retiré à une mission | 409 |
| Modification d'un engin retiré | 409 |
| Suppression d'un engin qui a un historique | 409, invite à le retirer du parc |

### Droits par rôle (API)

| Action | Admin | Gestionnaire | Conducteur | Anonyme |
|---|---|---|---|---|
| Consulter la flotte | ✅ | ✅ | ✅ | 401 |
| Créer, modifier, retirer, remettre au parc | ✅ | ✅ | 403 | 401 |
| Supprimer définitivement | ✅ | 403 | 403 | 401 |

### Tests automatisés

| Suite | Avant | Après | Résultat |
|---|---|---|---|
| Backend (`mvnw test`) | 80 | 112 | 112 réussis, 0 échec |
| Frontend (`vitest run`) | 23 | 37 | 37 réussis, 0 échec |
| Typage (`tsc --noEmit`) | OK | OK | aucune erreur |
| Build de production (`vite build`) | OK | OK | aucune erreur |
| Lint (`eslint`) | 1 avertissement | 1 avertissement | même avertissement qu'avant (`components/ui/index.tsx`, hors module) |

Nouveaux tests :

- `VehicleServiceTest` (22) : création, modification, retrait, remise au parc,
  suppression.
- `VehicleApiSecurityTest` (6) : droits par rôle, erreurs de saisie, corps de
  requête illisible.
- `AlertServiceTest` (+4) : alerte de fin de location.
- `vehicleForm.test.ts` (14) : corps de requête envoyé au serveur, vérifications
  du formulaire, calcul de fin de location.

Les suites existantes (chevauchement de missions, atelier, rapports, alertes)
passent toujours : pas de régression.

### Recette manuelle

Sur le serveur démarré avec le jar de production, puis dans le navigateur avec
le compte gestionnaire :

1. Création d'un engin loué depuis le formulaire : fiche et contrat affichés
   sur la page de l'engin.
2. Doublon de code saisi en minuscules : refusé avec un message clair.
3. Location finissant dans 5 jours : alerte « attention » visible avec le nom du
   prestataire.
4. Modification de la fiche : désignation, site et état mis à jour, compteurs
   inchangés.
5. Changement de type pendant une mission : refusé.
6. Retrait pendant une mission : refusé ; retrait hors mission : accepté, engin
   absent du parc, visible dans « Engins retirés du parc », alerte disparue.
7. Suppression par le gestionnaire : refusée (403) ; par l'administrateur : faite
   pour un engin sans historique, refusée pour un engin qui a une mission.
8. Journal d'audit : « Engin ajouté » et « Engin retiré du parc » enregistrés.
9. Console du navigateur : aucune erreur.

### Anomalies corrigées

| # | Anomalie | Correction |
|---|---|---|
| F1 | Pas de modification ni de suppression d'engin | Modification, retrait du parc, remise au parc et suppression ajoutés |
| F2 | Le formulaire d'ajout n'envoyait qu'une partie de la fiche : désignation, provenance et prestataire saisis étaient perdus sans message | Tous les champs du CDC envoyés et contrôlés côté serveur |
| F3 | Tableau de bord : « contrats externes arrivant à échéance » toujours à 0 (champ jamais renseigné par le serveur) | Calcul sur la date de fin de location, même préavis (15 jours) que l'alerte serveur |
| F4 | Page engin : bloc « contrat de location » lu depuis ce même champ absent, donc jamais affiché | Bloc reconstruit sur les données réelles du contrat |
| F5 | Aucune alerte avant la fin d'une location (CDC §5.6) | Alerte ajoutée |
| F6 | Risque d'erreur serveur à l'affichage d'un engin avec conducteur affecté (chargement différé hors transaction) | Réponse construite dans la transaction |
| F7 | Corps de requête illisible (valeur inconnue, encodage invalide) : réponse 500, comme une panne | Réponse 400 `MALFORMED_REQUEST` ; trouvée pendant la recette manuelle |
| F8 | Liste de la flotte : type et prestataire collés sur la même ligne (« PelleExterne — … ») | Prestataire affiché sous le type |

### Points ouverts

| # | Point | Suite prévue |
|---|---|---|
| O1 | Déploiement Docker non vérifié : Docker absent du poste | À faire sur un poste équipé (mission « déploiement ») |
| O2 | `docker-compose-mysql.yml` utilise l'image `mysql:8.0-alpine`, qui n'existe pas dans les images officielles MySQL | À corriger dans la mission « déploiement » |
| O3 | Le profil `dev` ne démarre pas : base H2 en mémoire vide, validation du schéma et Flyway désactivé (« Schema validation: missing table [audit_events] »). Préexistant, constaté pendant cette recette | Choisir une stratégie de schéma unique dans la mission « déploiement » |
| O4 | Rôles : le CDC (§7.2) prévoit 3 profils, la fiche de mission en cite 4 (Admin, Chef de projet, Opérateur, DG) | Arbitrage à demander avant la mission « rôles » |
| O5 | Les dépenses n'existent pas encore côté serveur | Module Dépenses ; la règle de suppression devra alors compter les dépenses dans l'historique |
| O6 | Avertissement de taille du bundle (> 500 kB) au build | Préexistant, sans effet fonctionnel ; découpage à prévoir |

---

## Module 2 — Contrôles départ / retour (branche `feat/controles-departs-retours`)

Branche construite sur celle du module Flotte (PR #1), qui doit être fusionnée
en premier.

### Ce qui a été livré

- Checklist d'état du CDC §5.4 (pneus, freins, éclairage, carrosserie)
  enregistrée au départ et au retour, avec l'observation du conducteur et le
  nom de l'auteur du contrôle.
- Chaque point demande une réponse explicite « OK » ou « Défaut ». Les cases
  étaient pré-cochées, ce qui permettait de valider sans regarder l'engin.
- Un point en défaut exige une description.
- Des freins en défaut au départ bloquent le départ : le contrôle est
  enregistré, l'engin est immobilisé et une intervention est ouverte. Le
  conducteur voit l'avertissement avant d'envoyer.
- Des freins en défaut au retour immobilisent l'engin tout de suite. Le
  gestionnaire ne peut plus le valider « conforme ».
- « Envoyer en maintenance » ouvre une intervention à l'atelier, avec le motif
  du gestionnaire et l'observation du conducteur.
- Page Départs & retours : checklists de départ et de retour côte à côte,
  verdicts, observations, départs refusés, et formulaire « Nouveau contrôle »
  (quotidien ou périodique) pour le gestionnaire.

### Règles métier vérifiées

| Règle | Réponse attendue |
|---|---|
| Départ ou retour sans checklist | 400 |
| Point en défaut sans description | 400 `ANOMALY_REQUIRED` |
| Kilométrage ou heures moteur au départ inférieurs au dernier relevé de l'engin | 400 `INVALID_COUNTER` |
| Kilométrage ou heures moteur au retour inférieurs au départ | 400 `INVALID_COUNTER` |
| Freins en défaut au départ | 409 `DEPARTURE_BLOCKED`, contrôle conservé, engin immobilisé, intervention ouverte |
| Départ d'un engin immobilisé | 409 `VEHICLE_UNAVAILABLE` |
| Validation « conforme » d'un engin dont le contrôle de retour est bloquant | 409 `VEHICLE_IN_WORKSHOP` |
| Retour non conforme | Mission close, intervention corrective ouverte avec le motif |
| Verdict déclaré « conforme » avec des freins en défaut | Le verdict reste « bloquant » : un verdict déclaré peut aggraver, jamais atténuer |

### Droits par rôle (API)

| Action | Admin | Gestionnaire | Conducteur |
|---|---|---|---|
| Démarrer, retourner une mission | 403 | 403 | ✅ ses missions seulement (403 sinon) |
| Lire une mission | ✅ | ✅ | ✅ ses missions seulement (403 sinon) |
| Valider un retour | ✅ | ✅ | 403 |
| Enregistrer un contrôle | ✅ | ✅ | ✅ engin de sa mission en cours seulement |
| Lire les contrôles | ✅ | ✅ | 403 |

### Tests automatisés

| Suite | Avant | Après | Résultat |
|---|---|---|---|
| Backend (`mvnw test`) | 112 | 129 | 129 réussis, 0 échec |
| Frontend (`vitest run`) | 37 | 52 | 52 réussis, 0 échec |
| Typage, build | OK | OK | aucune erreur |
| Lint | 1 avertissement | 1 avertissement | inchangé, hors module |

Nouveaux tests :

- `MissionChecksTest` (11) : départ, départ bloqué, défaut mineur,
  description exigée, compteurs, engin immobilisé, retour, retour bloquant,
  validation conforme et non conforme, remise en service après l'atelier.
- `MissionChecksApiTest` (5) : mission d'un autre conducteur, checklist
  obligatoire, départ bloqué (409 et contrôle conservé), parcours complet avec
  l'auteur du contrôle, contrôle conducteur limité à son engin.
- `MaintenanceWorkflowTest` (+1) : un verdict déclaré n'atténue pas des freins
  en défaut.
- `checklist.test.ts` (15) : verdict annoncé, saisie du conducteur, contrôle
  hors mission, corps de requête, rattachement des checklists aux relevés.

Les suites existantes passent toujours, dont l'anti-surréservation (10 tests).

### Recette manuelle

Serveur démarré avec le jar, interface conducteur en largeur téléphone
(375 px), interface gestionnaire sur ordinateur :

1. Conducteur : départ refusé tant que les quatre points n'ont pas de réponse.
2. Freins en défaut : l'avertissement « le départ sera refusé » s'affiche avant
   l'envoi.
3. Départ avec un défaut d'éclairage décrit : mission « en cours ».
4. Retour avec un kilométrage inférieur au départ : refusé, avec les deux
   valeurs dans le message, et le formulaire reste ouvert.
5. Retour corrigé avec un défaut de carrosserie : écarts affichés (137 km,
   7 h, 49 % de carburant).
6. Gestionnaire : les deux checklists, les verdicts, les observations et le nom
   du conducteur sont affichés sur le retour à contrôler.
7. « Envoyer en maintenance » avec un motif : mission close, intervention
   visible à l'Atelier avec le motif et l'observation du conducteur.
8. Départ avec freins en défaut (mission 2) : 409, mission toujours affectée,
   engin à l'atelier ; nouvel essai refusé. Le gestionnaire voit
   « Départ refusé » sur la mission.
9. « Nouveau contrôle » : un verdict aggravé sans description est refusé, puis
   enregistré avec la description.
10. Changement de compte gestionnaire → conducteur dans le même onglet : le
    conducteur voit son nom et sa mission, et ne lit que ses propres données.

### Anomalies corrigées

| # | Anomalie | Correction |
|---|---|---|
| C1 | La checklist et l'observation du conducteur n'étaient jamais envoyées au serveur | Envoyées et enregistrées comme contrôles de départ et de retour |
| C2 | Page Contrôles : les quatre points s'affichaient « en défaut » sur chaque retour | Checklist réelle, ou « non renseignée » pour les missions antérieures |
| C3 | Un départ ou un retour refusé par le serveur ressemblait à un succès : le conducteur revenait à l'accueil sans message | Le message du serveur reste affiché sur le formulaire |
| C4 | « Envoyer en maintenance » n'ouvrait aucune intervention : l'engin restait en maintenance sans pouvoir être remis en service | Intervention corrective ouverte avec le motif |
| C5 | L'auteur d'un contrôle n'était jamais enregistré (« Système » partout) | Auteur pris du compte connecté |
| C6 | Un conducteur pouvait démarrer, retourner ou lire la mission d'un autre | Vérification d'appartenance, 403 sinon |
| C7 | Un conducteur pouvait déclarer un contrôle bloquant sur n'importe quel engin, et donc l'immobiliser | Limité à l'engin de sa mission en cours |
| C8 | Un verdict déclaré « conforme » remettait en service un engin aux freins en défaut | Le verdict déclaré ne peut qu'aggraver |
| C9 | Aucune vérification que les compteurs avancent au départ, ni sur les heures moteur au retour | Contrôlés au départ et au retour |
| C10 | **Interface conducteur vide** : ses écrans ne chargeaient jamais les données, quelle que soit sa mission | Chargement ajouté à la mise en page conducteur |
| C11 | Après déconnexion, le compte suivant héritait des données du précédent sur le même appareil | Données effacées à chaque changement de compte |
| C12 | L'écran conducteur demandait 4 listes réservées à la gestion (4 refus 403 à chaque chargement) | Ces lectures ne sont plus faites pour un conducteur |

### Points ouverts

| # | Point | Suite prévue |
|---|---|---|
| O7 | Après un départ bloqué, la mission reste affectée à un engin immobilisé, et aucun écran ne permet de changer son engin ni de l'annuler | Module Missions ; à arbitrer |
| O8 | L'accueil conducteur affiche des horaires « 08:00 → 17:00 » fixes, sans rapport avec ceux de la mission | Mission « interface mobile » |
| O9 | Changement d'API : `/start` et `/return` exigent désormais la checklist | Sans effet sur ce dépôt ; à signaler si un autre client existe |

---

## Module 3 — Les quatre rôles (branche `feat/roles-quatre-profils`)

Branche construite sur celle du module Contrôles (PR #2).

Le CDC prévoit trois profils (§7.2), la fiche de mission en demande quatre.
Décision prise avec le client : **les quatre rôles de la fiche de mission.**

| Fiche de mission | Code en base | Ce que fait le profil |
|---|---|---|
| Admin | `ADMIN` | Tout, y compris les comptes et la suppression d'engins |
| Chef de projet | `GESTIONNAIRE` | Crée les missions, affecte engins et opérateurs, valide les retours (CDC §5.3.1) |
| Opérateur | `CONDUCTEUR` | Sur le terrain : sa mission, départ, retour, carburant, contrôle de son engin |
| DG | `DG` (nouveau) | Consultation seule : tableau de bord, alertes, rapports, coûts, flotte, missions (CDC §5.6) |

Les codes `GESTIONNAIRE` et `CONDUCTEUR` sont conservés : ils sont stockés sur
les comptes existants. Seuls les libellés affichés changent, sans migration.

### Ce qui a été livré

- Rôle DG côté serveur : lecture des engins, missions, opérateurs, alertes,
  carburant, contrôles, atelier, rapports et export CSV. Aucune écriture.
- Interface DG : menu propre (Pilotage, Consultation), tableau de bord
  « Vue direction générale », boutons de création, modification et retrait
  masqués. Les écrans d'exploitation (départs et retours, atelier, opérateurs,
  création de mission, comptes) le renvoient au tableau de bord.
- Libellés « Chef de projet » et « Opérateur » partout : menu, comptes,
  connexion, paramètres, page d'accueil publique, messages à l'opérateur.
- Écran Utilisateurs : l'administrateur crée maintenant des comptes chef de
  projet, direction générale ou administrateur. Les opérateurs restent créés
  depuis l'écran Conducteurs, avec leur fiche et leurs habilitations.
- Compte de démonstration `dg@smartfleet.com` (base vide uniquement).

### Matrice des droits

`RoleMatrixApiTest` appelle **43 routes** de l'API avec chacun des quatre
profils, soit 172 vérifications. Un profil non prévu doit recevoir le refus
d'accès (403 `FORBIDDEN`), un profil prévu doit passer le contrôle d'accès.

| Domaine | Admin | Chef de projet | Opérateur | DG |
|---|---|---|---|---|
| Consulter engins | ✅ | ✅ | ✅ | ✅ |
| Créer, modifier, retirer un engin | ✅ | ✅ | 403 | 403 |
| Supprimer un engin | ✅ | 403 | 403 | 403 |
| Consulter toutes les missions | ✅ | ✅ | 403 (les siennes seulement) | ✅ |
| Créer, affecter, valider une mission | ✅ | ✅ | 403 | 403 |
| Démarrer, retourner une mission | 403 | 403 | ✅ | 403 |
| Consulter opérateurs, alertes, carburant, contrôles, atelier | ✅ | ✅ | 403 | ✅ |
| Saisir carburant, contrôle | ✅ | ✅ | ✅ | 403 |
| Atelier (planifier, démarrer, clôturer) | ✅ | ✅ | 403 | 403 |
| Rapports et export CSV | ✅ | ✅ | 403 | ✅ |
| Comptes utilisateurs, journal complet | ✅ | 403 | 403 | 403 |

Toutes les règles des trois profils existants étaient déjà correctes : la
matrice n'a trouvé aucun écart, elle les fige désormais.

À noter : un corps de requête invalide reçoit un 400 avant le contrôle
d'accès. Rien n'est exécuté, mais la matrice envoie des corps valides pour
que ce 400 ne masque pas un droit manquant.

### Tests automatisés

| Suite | Avant | Après | Résultat |
|---|---|---|---|
| Backend (`mvnw test`) | 129 | 175 | 175 réussis, 0 échec |
| Frontend (`vitest run`) | 52 | 59 | 59 réussis, 0 échec |
| Typage, build | OK | OK | aucune erreur |
| Lint | 1 avertissement | 1 avertissement | inchangé, hors module |

Nouveaux tests :

- `RoleMatrixApiTest` (46) : la matrice (43 routes), le chargement complet de
  la vue DG, la création d'un compte DG puis sa connexion, le refus d'un rôle
  inconnu et d'un opérateur sans fiche.
- `roles.test.ts` (7) : libellés, droits d'action, écran d'arrivée, aucune
  permission d'écriture pour la DG, contrôle du formulaire de compte.

### Recette manuelle

Serveur démarré avec le jar sur une base vide :

1. Connexion DG : menu Pilotage / Consultation, « Vue direction générale »,
   pas de bouton « Traiter » sur les retours.
2. Flotte, fiche engin, missions : consultables, sans bouton d'ajout, de
   modification ni de retrait.
3. Adresses directes `/controles`, `/missions/nouvelle`, `/utilisateurs` :
   retour au tableau de bord.
4. Rapports : affichés. Toutes les lectures de la session DG répondent 200.
5. Écritures DG envoyées directement à l'API (engin, atelier, compte) : 403.
6. Administrateur : la liste affiche les quatre rôles avec leurs libellés.
   Création sans rôle refusée (« Choisissez un rôle. »), puis compte DG créé
   et ajouté à la liste.

### Anomalies corrigées

| # | Anomalie | Correction |
|---|---|---|
| R1 | Aucun rôle DG : la direction n'avait pas d'accès | Rôle DG en consultation seule |
| R2 | L'écran Utilisateurs ne faisait que lister : impossible de créer un compte chef de projet ou DG sur une version déployée | Création de compte par l'administrateur |
| R3 | Créer un compte avec un rôle inconnu provoquait une erreur 500 | 400 `INVALID_ROLE` |
| R4 | Un opérateur créé par l'écran comptes n'avait pas de fiche : aucune mission possible, écran terrain vide | Refusé (400), renvoi vers l'écran Conducteurs |
| R5 | L'inscription proposait « Gestionnaire » et « Administrateur », mais le serveur crée toujours un opérateur, sans le dire | Choix retiré, formulaire annoncé comme création d'opérateur |
| R6 | L'inscription acceptait 6 caractères alors que le serveur en exige 8 : refus après envoi | 8 caractères des deux côtés |
| R7 | Aucune longueur minimale pour un mot de passe créé par l'administrateur | 8 caractères minimum |
| R8 | Libellés « Gestionnaire de flotte » et « Conducteur » au lieu du vocabulaire du CDC et de la fiche de mission | « Chef de projet » et « Opérateur » |

### Points ouverts

| # | Point | Suite prévue |
|---|---|---|
| O10 | Le compte de démonstration DG n'est créé que sur une base vide (et pas par la migration MySQL) | Sur une base existante, l'administrateur le crée depuis Utilisateurs |
| O11 | Aucun écran pour désactiver ou supprimer un compte ; l'API laisse supprimer son propre compte ou le dernier administrateur | À traiter avec l'administration des comptes |
| O12 | La page d'accueil publique annonce des photos et des rapports journaliers signés, absents de l'application | À aligner avant la remise au client |

---

## Module 4 — Dépenses (branche `feat/depenses`)

Branche construite sur celle du module Rôles (PR #3).

CDC §5.5 : chaque dépense (péage, lavage, réparation, pièces, location d'engin
externe) est saisie et rattachée à l'engin et à la mission, pour comparer les
dépenses réelles au budget de la mission. CDC §5.6 : la direction suit les
coûts cumulés par engin, par chantier et par période.

### Ce qui a été livré

- Côté serveur, les dépenses n'existaient pas. Ajout de la table `expenses`
  (migration `V007`) et de l'API `/api/expenses` : saisie, consultation
  filtrée par engin, mission et période, suppression. Saisie et suppression
  sont inscrites au journal.
- Écran Dépenses branché sur l'API : choix du mois (mois en cours par défaut),
  filtre par engin, recherche, filtre par type, répartition par type, liste,
  suppression avec confirmation.
- Coût d'exploitation : dépenses saisies, carburant (les pleins) et atelier
  (coût des interventions clôturées), additionnés sans double saisie.
- Détail mission : budget prévu, carburant, autres dépenses, coût réel en
  pourcentage du budget, alerte de dépassement, liste des dépenses.
- Fiche engin, onglet Dépenses : coût cumulé de l'engin (carburant, dépenses,
  atelier) et ses dépenses.
- Tableau de bord : coûts du mois en cours.

### Règles métier vérifiées

| Règle | Résultat |
|---|---|
| Une dépense est toujours rattachée à un engin | Sans engin ni mission : 400 `VEHICLE_REQUIRED` |
| Une dépense de mission prend l'engin de la mission | Engin déduit ; engin différent de celui de la mission : 400 `VEHICLE_MISMATCH` |
| Montant entier et positif, libellé et type obligatoires | 400 sinon ; type inconnu (dont l'ancien « Carburant ») : 400 `MALFORMED_REQUEST` |
| Pas de date dans le futur | 400 `FUTURE_DATE` |
| Période incohérente (début après fin) | 400 `INVALID_PERIOD` |
| Date mal écrite dans l'adresse | 400 `INVALID_PARAMETER` (500 auparavant) |
| Un engin qui a des dépenses ne peut pas être supprimé | 409 `VEHICLE_HAS_HISTORY`, le message compte les dépenses ; retrait du parc toujours possible |
| Le carburant et l'atelier ne se saisissent pas en dépense | Types réservés aux dépenses ; l'écran le rappelle quand on choisit « Réparation » |

### Droits par rôle (API)

`RoleMatrixApiTest` couvre maintenant **46 routes**, dont les trois de
`/api/expenses`.

| Action | Admin | Chef de projet | Opérateur | DG |
|---|---|---|---|---|
| Consulter les dépenses | ✅ | ✅ | 403 | ✅ |
| Saisir, supprimer une dépense | ✅ | ✅ | 403 | 403 |

### Tests automatisés

| Suite | Avant | Après | Résultat |
|---|---|---|---|
| Backend (`mvnw test`) | 175 | 185 | 185 réussis, 0 échec |
| Frontend (`vitest run`) | 59 | 73 | 73 réussis, 0 échec |
| Typage, build | OK | OK | aucune erreur |
| Lint | 1 avertissement | 1 avertissement | inchangé, hors module |

Nouveaux tests :

- `ExpenseApiTest` (7) : dépense de mission, rattachement engin et mission,
  contrôles de saisie, filtres par engin, mission et période, suppression
  journalisée, engin à historique non supprimable, engin porté par un plein.
- `RoleMatrixApiTest` : trois routes de plus, et les dépenses dans le
  chargement complet de la vue DG.
- `expenses.test.ts` (14) : contrôle du formulaire, conversion vers et depuis
  l'API, mois et périodes, coût d'une période et d'un engin, coût réel d'une
  mission face à son budget, montant exact, ordre de la liste.

### Recette manuelle

Serveur démarré avec le jar sur une base vide. Jeu d'essai : une mission
MS-0001 (ENG-001, budget 150 000 FCFA) avec deux pleins (84 000 FCFA), une
intervention d'atelier clôturée sur ENG-002 (85 000 FCFA).

1. Chef de projet, écran Dépenses : carburant 84 000, atelier 85 000, coût
   d'exploitation 169 000 FCFA pour décembre.
2. Envoi du formulaire vide : « Choisissez l'engin concerné, ou la mission. »
   Le formulaire reste ouvert.
3. Péage de 3 500 FCFA sur MS-0001 : l'engin ENG-001 se remplit seul, le
   montant tapé « 3 500 » est accepté. Dépense enregistrée, total à 173 000.
4. Lavage hors mission sur ENG-002 daté du 25 décembre : refusé (date future).
   Daté du 20 novembre : enregistré, le message indique qu'il est rangé en
   novembre ; les chiffres de décembre ne bougent pas.
5. « Toutes les périodes », filtre ENG-002, recherche « MS-0001 » : listes et
   totaux justes.
6. Détail MS-0001 : coût réel 87 500 FCFA (58 % du budget). Après une location
   de 80 000 FCFA : 167 500 FCFA (112 %), « Budget dépassé de 17 500 FCFA ».
7. Suppression de cette location depuis l'écran Dépenses : confirmation, puis
   retour à 173 000.
8. DG : coûts du mois sur le tableau de bord, écran Dépenses sans bouton
   d'ajout ni de suppression, fiche engin consultable.
9. Fiche ENG-001 : carburant à 0. Cause : l'API des pleins n'envoyait pas
   l'engin (anomalie D7). Corrigé, puis vérifié : 84 000 FCFA de carburant,
   et la page Carburant affiche enfin l'engin de chaque plein.

Les défauts trouvés sur le nouvel écran pendant la recette (note mal mise en
page, erreur restée affichée après correction, montants arrondis au millier,
dépense saisie après coup placée en tête) ont été corrigés avant livraison.

Migrations : la base a aussi été créée par Flyway avec validation du schéma
(réglage du `docker-compose` MySQL), sur H2 en mode MySQL. La table
`expenses` de `V007` correspond au code. Le reste du schéma, non (point O14).

### Anomalies corrigées

| # | Anomalie | Correction |
|---|---|---|
| D1 | « Ajouter » n'enregistrait rien : le formulaire se fermait et la saisie était perdue (ni table ni API dépenses) | Table et API ; l'erreur du serveur s'affiche dans le formulaire, qui reste ouvert |
| D2 | Impossible de rattacher une dépense à une mission, et date forcée au jour de saisie | Champ mission (il fixe l'engin), date saisie |
| D3 | En-tête « Ce mois » qui additionnait toutes les dépenses depuis l'origine | Choix du mois, mois en cours par défaut |
| D4 | Types « Carburant » et « Maintenance » : les pleins et l'atelier étaient à ressaisir, donc comptés deux fois | Types du CDC §5.5 ; carburant et atelier repris de leur saisie d'origine |
| D5 | Détail mission : « dépenses réelles » sans le carburant, premier poste d'un chantier | Coût réel = pleins + dépenses, pourcentage du budget, alerte de dépassement |
| D6 | Tableau de bord : bloc Coûts sur tous les pleins depuis l'origine, et somme des budgets de missions affichée comme un coût | Coûts du mois : carburant, dépenses, atelier, total |
| D7 | Un plein ne portait pas son engin dans l'API : colonne Engin vide sur la page Carburant, carburant imputé à aucun engin | Engin de la mission ajouté à la réponse ; trouvée pendant la recette |
| D8 | Un engin ayant des dépenses pouvait être supprimé | Dépenses comptées dans l'historique qui bloque la suppression |
| D9 | Date mal écrite dans une adresse de l'API : erreur 500 | 400 `INVALID_PARAMETER` |

Le point O5 du module 1 (dépenses absentes côté serveur, règle de suppression
d'un engin) est levé.

### Points ouverts

| # | Point | Suite prévue |
|---|---|---|
| O13 | L'opérateur ne peut pas saisir de dépense (un péage payé sur le terrain passe par le chef de projet) | À arbitrer avec la mission « interface mobile » |
| O14 | **Les migrations ne correspondent pas au code.** Table `drivers` sans `user_id`, `license_type`, `vehicle_categories` ; `skills` en JSON au lieu de texte. Avec Flyway et la validation du schéma (configuration MySQL du `docker-compose`), le serveur ne démarre pas. Préexistant ; vérifié sur H2 en mode MySQL, pas sur un vrai MySQL | Migration de rattrapage dans la mission « déploiement », testée sur MySQL |
| O15 | Les coûts par engin, mission et période sont calculés dans le navigateur à partir des listes complètes ; pas d'API de synthèse (CDC §5.6) | Module Rapports |
| O16 | Page Carburant : « Volume ce mois » et « Coût ce mois » additionnent tous les pleins depuis l'origine (même défaut que D3) | Module Rapports |

---

## Module 5 — Rapports (branche `feat/rapports`)

Branche construite sur celle du module Dépenses (PR #4).

CDC §5.6 : une vue de synthèse pour la direction et le suivi des coûts,
« dépenses cumulées par engin, par chantier et par période ».

### Ce qui a été livré

- Côté serveur, nouvelle route `GET /api/reports/costs?from=&to=` : coûts de
  la période (carburant, dépenses, atelier) par engin, par chantier, par mois,
  et budget face au coût réel de chaque mission active sur la période.
  Chaque regroupement répartit exactement le total.
- Écran Rapports refait, avec un choix de période (mois en cours, mois
  précédent, année en cours, année précédente, depuis le début) et huit
  rapports : synthèse direction, coûts par engin, par chantier, par mois,
  budget et coût réel des missions, état du parc, pleins, dépenses.
- Synthèse direction : état du parc, des missions, des opérateurs et des
  alertes à l'instant (route `/api/reports`, jusque-là jamais appelée par
  l'interface), puis coûts et budgets de la période.
- Exports CSV et impression (PDF) sur les huit rapports, avec ligne de total.

### Règles métier vérifiées

| Règle | Résultat |
|---|---|
| Un plein compte à sa date de saisie, une dépense à sa date, l'atelier à la clôture | Mêmes règles que l'écran Dépenses |
| Intervention d'atelier non clôturée ou sans coût | Non comptée |
| Coûts sans mission (dépenses hors mission, atelier) | Regroupés sous « Hors chantier », en dernier |
| Engin sans coût sur la période | Listé à zéro : un engin qui ne coûte rien ne travaille peut-être pas |
| Mission qui déborde de la période | Listée avec son coût complet, celui qui se compare au budget |
| Somme des lignes de chaque regroupement | Égale au total (vérifié par test, avec et sans période) |
| Période incohérente, date mal écrite | 400 `INVALID_PERIOD`, 400 `INVALID_PARAMETER` |

### Droits par rôle (API)

`RoleMatrixApiTest` couvre maintenant **47 routes**.

| Action | Admin | Chef de projet | Opérateur | DG |
|---|---|---|---|---|
| Coûts de la période (`/api/reports/costs`) | ✅ | ✅ | 403 | ✅ |

### Tests automatisés

| Suite | Avant | Après | Résultat |
|---|---|---|---|
| Backend (`mvnw test`) | 185 | 190 | 190 réussis, 0 échec |
| Frontend (`vitest run`) | 73 | 87 | 87 réussis, 0 échec |
| Typage, build | OK | OK | aucune erreur |
| Lint | 1 avertissement | 1 avertissement | inchangé, hors module |

Nouveaux tests :

- `CostReportApiTest` (4) : un mois, deux mois avec dépassement de budget,
  cohérence des regroupements sur l'année et sans période, refus des périodes
  invalides. Jeu d'essai daté de 2031, hors des données de démonstration.
- `RoleMatrixApiTest` : la nouvelle route, et sa lecture par la DG.
- `reports.test.ts` (14) : cellules CSV (nombres, formules neutralisées,
  guillemets), fichier complet, échappement de la page imprimable, périodes
  (janvier, février bissextile), tableaux de coûts, de missions, synthèse,
  pleins et dépenses de la période.

### Recette manuelle

Serveur démarré avec le jar sur une base vide. Jeu d'essai : mission MS-0001
(ENG-001, budget 150 000 FCFA, deux pleins pour 84 000, péage de 3 500),
mission MS-0002 (ENG-003, budget 50 000, location de 80 000) dont le chantier
s'appelle `<b>Cocody</b> =1+1`, une intervention clôturée sur ENG-002
(85 000), un lavage le mois précédent (7 000).

1. DG, synthèse direction de décembre : 8 engins, 88 % de disponibilité,
   carburant 84 000, dépenses 83 500, atelier 85 000, coût d'exploitation
   252 500 FCFA, dont péage 3 500 et location 80 000 ; 2 missions,
   1 en dépassement. Identique à la réponse du serveur.
2. Coûts par chantier : Yopougon 87 500, puis `<b>Cocody</b> =1+1` affiché
   tel quel (le HTML n'est pas interprété), « Hors chantier » 85 000 en
   dernier, total 252 500.
3. Le tableau dépassait de son panneau : dernière colonne coupée, sans
   défilement (anomalie P8). Corrigé, puis vérifié.
4. Budget et coût réel : MS-0001 87 500 (58 %), MS-0002 80 000 (160 %),
   total 167 500 pour 200 000 de budget (84 %).
5. Coûts par mois, année 2026 : douze mois, novembre à 7 000, décembre à
   252 500, total 259 500.
6. État du parc : le choix de période disparaît, l'état est celui du jour.
7. Page Carburant : « chiffres de décembre 2026 ».

L'échappement de la page imprimable et la neutralisation des formules CSV
sont vérifiés par les tests unitaires : l'impression ouvre la boîte de
dialogue du navigateur, que la recette n'a pas pilotée.

### Anomalies corrigées

| # | Anomalie | Correction |
|---|---|---|
| P1 | **Injection de code dans l'impression (PDF)** : les données (chantier, libellé, station…) étaient écrites telles quelles dans une page de la même origine que l'application. Un nom de chantier contenant du HTML y aurait exécuté un script, avec accès au jeton de session stocké dans le navigateur. Constaté à la lecture du code | Tout est échappé ; test avec un script dans le titre et dans une cellule |
| P2 | Export CSV : un texte commençant par `=`, `+`, `-` ou `@` devenait une formule à l'ouverture dans Excel | Préfixé d'une apostrophe, qui le garde en texte |
| P3 | Aucun coût par engin ni par chantier, aucune période (CDC §5.6) ; la route de synthèse du serveur n'était jamais appelée | Route des coûts, choix de période, synthèse serveur |
| P4 | « Dépenses totales » ne comptait ni le carburant ni l'atelier | Coût d'exploitation complet, détail par source |
| P5 | CSV : montants écrits avec des espaces (« 150 000 »), donc lus comme du texte par Excel ; dates des pleins au format technique, mission sous forme d'identifiant | Nombres bruts, dates AAAA-MM-JJ, codes de mission |
| P6 | Page Carburant : « Volume ce mois » et « Coût ce mois » additionnaient tous les pleins depuis l'origine (point O16) | Mois en cours seulement, nommé dans l'en-tête |
| P7 | « Conducteur(s) » restait dans le menu, le titre de l'écran, la liste des missions et les rapports | « Opérateur(s) », comme partout depuis le module 3 |
| P8 | Tableaux larges coupés à droite, sans défilement, sur tous les écrans de liste ; trouvée pendant la recette | Défilement horizontal |

Le point O15 du module 4 (pas d'API de synthèse des coûts) est levé. Les
écrans Dépenses et tableau de bord gardent leur calcul dans le navigateur,
avec les mêmes règles.

### Points ouverts

| # | Point | Suite prévue |
|---|---|---|
| O17 | Un plein est daté de sa saisie : saisi en retard, il compte le jour de la saisie (aucun champ date) | À arbitrer avec la mission « interface mobile » |
| O18 | L'export CSV du serveur (`/api/reports/export/csv`) n'est utilisé par aucun écran | Conservé pour un usage externe ; à retirer si personne ne s'en sert |


---

## Module 6 — Anti-surbooking et interface mobile (branche `feat/surbooking-mobile`)

Branche construite sur celle du module Rapports (PR #5).

Fiche de mission : « vérifier le moteur anti-surbooking et l'interface mobile
opérateur ». CDC §5.1 : « une vue calendrier simple par engin et par période,
pour éviter les doubles affectations » ; §5.2 : catégories d'engins
autorisées par opérateur.

### Démarche

Le moteur a d'abord été éprouvé par des appels directs à l'API, sur une base
vide : chevauchements, habilitations, réaffectation, départs, et huit
créations simultanées du même engin. Le contrôle de chevauchement de base
était juste (même engin ou même opérateur, un jour commun suffit, une mission
clôturée libère la période). Les failles trouvées sont listées plus bas
(S1 à S13), corrigées, puis rejouées.

### Ce qui a été livré

- **Moteur (serveur)** :
  - réservations verrouillées (engin, opérateur, mission) pendant le contrôle ;
  - habilitation et indisponibilité de l'opérateur vérifiées à la création
    et à la réaffectation ;
  - réaffectation limitée aux missions pas encore parties ;
  - au départ, l'engin et l'opérateur ne doivent être sur aucune autre
    mission ;
  - départ anticipé accepté si la période avancée est libre ;
  - statuts tenus à jour d'après les missions.
- **Disponibilités par période** : `GET /api/missions/availability?start=&end=`
  donne, pour chaque engin et chaque opérateur, s'il est libre, sinon
  pourquoi et à cause de quelles missions.
- **Assistant de création** : il propose les engins et les opérateurs libres
  sur la période saisie, et non plus selon l'état du jour. Chaque
  indisponibilité est expliquée. Un refus du serveur affiche la mission en
  cause et les engins libres à la place.
- **Planning des engins** (nouvel écran, CDC §5.1) : deux semaines, une ligne
  par engin, une barre par mission, colorée selon son état. Le chef de projet
  réserve un jour libre d'un clic. La DG le consulte en lecture seule.
- **Interface mobile opérateur** :
  - la mission affichée est la bonne ;
  - prochaines missions et retours en attente de validation ;
  - période réelle, sans horaires inventés ;
  - avertissement en cas de départ anticipé ou tardif ;
  - formulaires de départ et de retour protégés contre une mission dans le
    mauvais état.

### Règles métier vérifiées

| Règle | Résultat |
|---|---|
| Même engin ou même opérateur, un jour commun | 409 `VEHICLE_OVERBOOKED` / `DRIVER_OVERBOOKED`, avec les missions en cause |
| Huit créations simultanées du même engin, ou du même opérateur | Une mission créée, sept refus 409, aucune erreur serveur |
| Opérateur non habilité pour le type d'engin (casse ignorée) | 409 `DRIVER_NOT_QUALIFIED`, avec ses habilitations |
| Opérateur déclaré indisponible | 409 `DRIVER_UNAVAILABLE` |
| Réaffecter une mission partie | 409 `INVALID_STATE` ; la mission reste en cours |
| Réaffecter une mission pas encore partie | L'ancien opérateur est libéré, le nouveau réservé |
| Départ d'un engin encore en mission, ou dont le retour attend sa validation | 409 `VEHICLE_BUSY`, qui nomme la mission |
| Départ d'un opérateur déjà en mission | 409 `DRIVER_BUSY` |
| Départ anticipé, période avancée libre | Accepté ; la mission commence le jour du départ |
| Départ anticipé qui empiète sur une autre réservation | 409, mission inchangée |
| Retour enregistré | L'opérateur est libre ; l'engin reste pris jusqu'à la validation |
| Réservation future d'un engin en mission | L'engin reste « en mission » |
| Validation, ou fin d'atelier, d'un engin réservé ensuite | L'engin repasse « réservé », pas « disponible » |
| Engins de remplacement proposés | Même type, libres sur la période, même s'ils sont réservés à une autre date |
| Disponibilités sans dates, ou fin avant début | 400 `MISSING_PARAMETER`, 400 `INVALID_PERIOD` |

### Droits par rôle (API)

`RoleMatrixApiTest` couvre maintenant **48 routes**.

| Action | Admin | Chef de projet | Opérateur | DG |
|---|---|---|---|---|
| Disponibilités par période (`/api/missions/availability`) | ✅ | ✅ | 403 | ✅ |
| Écran Planning | ✅ (réserve) | ✅ (réserve) | — | ✅ (lecture) |

### Tests automatisés

| Suite | Avant | Après | Résultat |
|---|---|---|---|
| Backend (`mvnw test`) | 190 | 206 | 206 réussis, 0 échec |
| Frontend (`vitest run`) | 87 | 98 | 98 réussis, 0 échec |
| Typage, build | OK | OK | aucune erreur |
| Lint | 1 avertissement | 1 avertissement | inchangé, hors module |

Nouveaux tests :

- `MissionOverbookingTest` (+13) : habilitations, indisponibilité, statuts
  préservés, réaffectation, engin et opérateur déjà partis, libération au
  retour, départ anticipé (accepté, puis refusé s'il empiète), alternatives
  par période, disponibilités avec raisons et missions en cause, opérateur
  libre après son retour.
- `MissionBookingConcurrencyTest` (2) : huit réservations simultanées du même
  engin, puis du même opérateur, chacune dans sa propre transaction.
  **Contre-épreuve** : verrou retiré, les deux tests échouent (deux missions
  créées pour une seule place) ; verrou remis, ils passent.
- `RoleMatrixApiTest` : la route des disponibilités.
- `booking.test.ts` (11) : calcul des jours (changement de mois et d'année,
  lundi de la semaine), habilitation, mission courante de l'opérateur (en
  cours avant une mission future créée plus tôt, prochaine mission avant un
  retour en attente), situation du départ (anticipé, dans la période,
  tardif), barres du planning (coupées aux bords, sur deux lignes en cas de
  recouvrement, jours réservés).

### Recette manuelle

Serveur démarré avec le jar sur une base vide. Jeu d'essai : MS-0001 (ENG-002,
Moussa, du 20 au 22 décembre) créée avant MS-0002 (ENG-001, Moussa, du 10 au
12, démarrée), MS-0003 (ENG-004, Awa, du 13 au 15).

1. API, scénarios fautifs rejoués : opérateur « Camion » sur une chargeuse
   refusé ; réaffectation de MS-0002 en cours refusée ; réservation de
   ENG-001 pour le 25 : il reste « en mission » ; huit créations simultanées
   sur ENG-006 : une mission, sept refus 409, aucune erreur dans le journal.
2. Chef de projet, Planning : barres de MS-0002 et MS-0003 aux bons jours,
   aujourd'hui en surbrillance, missions hors des deux semaines absentes.
3. Clic sur un jour libre de ENG-002 : l'assistant s'ouvre sur cet engin et
   ce jour. ENG-002, réservé le 20, est proposé pour les 11 et 12 (l'ancien
   assistant le grisait). ENG-001 est grisé avec « MS-0002 · Chantier Cocody
   · du 10 au 12 décembre 2026 ».
4. ENG-005 (chargeuse) : 2 opérateurs habilités et libres ; Moussa grisé,
   « Non habilité Chargeuse », avec sa mission en cours.
5. Pendant le récapitulatif, un administrateur réserve ENG-005 le 11 par
   l'API. « Créer la mission » : refus affiché avec « Déjà pris : MS-0006 »
   et ENG-004 proposé ; retour à l'étape Engin, listes rechargées (Awa
   apparaît alors prise). La première tentative n'affichait que le texte
   (anomalie S12) : corrigé, puis vérifié.
6. ENG-004 choisi depuis la proposition, même opérateur : MS-0007 créée,
   fiche de mission ouverte.
7. Opérateur, écran de téléphone (375 × 812) : l'accueil montre MS-0002 en
   cours (et non MS-0001, créée avant), MS-0001 sous « À venir », la période
   en jours sans horaire.
8. Retour de MS-0002 : l'écran de fin montre bien MS-0002 (75 km, 7 h,
   30 %). L'accueil passe à MS-0001, avec l'avertissement « Départ prévu le
   20 décembre 2026 », et MS-0002 sous « Retours en attente de validation ».
9. Départ anticipé de MS-0001 : d'abord refusé à tort, MS-0002 rentrée
   comptant encore pour l'opérateur (anomalie S11). Corrigé, test ajouté,
   serveur relancé : départ accepté, mission « du 10 au 22 décembre ».
10. Formulaire de départ rouvert par son lien : « Aucun départ à enregistrer :
    la mission MS-0001 est en cours ». Ouvert directement avant cela, il
    reprenait bien les compteurs de l'engin.
11. DG, Planning : barres et états justes, ni bouton de création ni jour
    réservable ; « Planning » présent dans son menu.

Aucune erreur dans les journaux du serveur sur l'ensemble de la recette.

### Anomalies corrigées

| # | Anomalie | Correction |
|---|---|---|
| S1 | **Double réservation possible sous accès simultanés.** Huit créations simultanées du même engin sur la même période : une mission, quatre refus, trois erreurs serveur. Le contrôle de chevauchement laissait tout passer ; seul l'unicité du numéro de mission a empêché les doublons, par chance | Verrou sur l'engin et l'opérateur pendant le contrôle ; test de concurrence avec contre-épreuve |
| S2 | Habilitations non vérifiées par le serveur : un opérateur « Camion » affecté à une chargeuse, un autre à un chariot élévateur ; un opérateur indisponible était aussi accepté | Vérifiées à la création et à la réaffectation (CDC §5.2) |
| S3 | Réaffecter une mission en cours la remettait à « affectée » : second départ et second contrôle possibles ; l'ancien opérateur restait marqué en mission ; aucune vérification d'habilitation | Réaffectation limitée aux missions pas encore parties ; ancien opérateur libéré |
| S4 | Deux missions du même engin, ou du même opérateur, pouvaient être en cours ensemble ; un départ trois jours en avance n'était pas confronté au planning | Contrôles au départ ; départ anticipé seulement sur une période libre, qui devient celle de la mission |
| S5 | Statuts écrasés : une réservation future faisait passer un engin en mission à « réservé » ; la validation d'un retour ou la fin d'un passage à l'atelier le remettait « disponible » malgré une mission à venir | Statuts déduits des missions ouvertes |
| S6 | Assistant fondé sur l'état du jour : un engin réservé le mois prochain était grisé pour cette semaine, un engin en mission aujourd'hui pour toute date. Les contrôles faits dans le navigateur contredisaient le serveur : savoir-faire au lieu des habilitations, dates comparées comme du texte (chevauchement d'un jour non vu). Les alternatives proposées par le serveur excluaient aussi les engins réservés à une autre date | Disponibilités par période fournies par le serveur ; contrôles du navigateur retirés |
| S7 | Pas de vue calendrier par engin (CDC §5.1) | Écran Planning |
| S8 | Mobile : l'accueil prenait la première mission ouverte dans l'ordre de création. Une mission future créée plus tôt masquait celle en cours, et « Démarrer » visait la mauvaise | Mission en cours d'abord, puis la prochaine à partir |
| S9 | Mobile : horaires « 08:00 → 17:00 » affichés pour toute mission (point O8) | Période et durée réelles |
| S10 | Mobile : formulaires de départ et de retour ouverts quel que soit l'état de la mission (refus du serveur après toute la saisie). L'écran de fin d'un retour pouvait montrer la mission suivante. Compteurs vides quand le formulaire était ouvert par son lien | Formulaire limité au bon état ; mission fixée à l'ouverture ; compteurs repris à l'arrivée des données |
| S11 | Un opérateur rentré restait compté sur sa mission jusqu'à la validation du chef de projet : sa mission suivante ne pouvait pas partir. Trouvée pendant la recette | Rentré, l'opérateur est libre ; l'engin reste pris jusqu'à la validation |
| S12 | Le refus du serveur perdait son code et ses détails en route (missions en cause, engins de remplacement) : l'assistant n'en affichait que le texte. Trouvée pendant la recette | Les erreurs de l'API gardent code et détails |
| S13 | Paramètre obligatoire absent, ou écriture concurrente refusée par la base : erreur 500 | 400 `MISSING_PARAMETER` ; 409 `CONCURRENT_UPDATE` « réessayez » |

Le point O8 du module 2 est levé.

### Points ouverts

| # | Point | Suite prévue |
|---|---|---|
| O19 | Aucun écran pour annuler une mission ou changer son opérateur (la route de réaffectation est désormais sûre, mais aucun écran ne l'appelle). Une mission créée par erreur garde l'engin réservé ; rejoint O7 | Statut « annulée » et écran de réaffectation, à arbitrer |
| O20 | Deux créations simultanées sur des engins différents peuvent recevoir le même numéro de mission : la seconde reçoit « réessayez » (409) au lieu d'une erreur 500, mais doit être refaite | Numérotation par séquence |
| O21 | Une mission en retard (encore en cours après sa date de fin) ne bloque pas une réservation qui commence après cette date. Le départ suivant est bien refusé (`VEHICLE_BUSY`), mais tard | Alerte « retour en retard » |
| O22 | Verrous vérifiés sur H2 en mode MySQL, pas sur un vrai MySQL (Docker absent) | À rejouer dans la mission « déploiement » |
| O23 | Les missions se réservent à la journée : deux demi-journées sur le même engin sont impossibles | Conforme au CDC ; à revoir si le besoin apparaît |

La saisie hors connexion sur mobile est hors du périmètre de la phase 1
(CDC §6) : l'interface opérateur reste une page web adaptée au téléphone.

---

## Module 7 — Déploiement Docker (branche `feat/deploiement`)

Branche construite sur celle du module 6 (PR #6).

Fiche de mission : « vérifier le déploiement Docker ». CDC §7 : hébergement
avec sauvegardes régulières, connexions chiffrées.

### Point de départ

Docker Desktop est maintenant installé sur le poste (Docker 29.10, 8
processeurs, 8 Go) : le déploiement peut enfin être vérifié (point O1).

Le dépôt contenait trois chemins de déploiement :

| Chemin | Base | État constaté |
|---|---|---|
| `docker-compose.yml` | H2 (fichier) | L'image de l'API ne se construit pas sur ce poste (I3) ; l'interface n'est jamais « healthy » (I4) ; la base n'est pas celle de la production |
| `docker-compose-mysql.yml` | MySQL | Inutilisable (I1) |
| Render + Neon + Vercel (`render.yaml`, `vercel.json`) | PostgreSQL | Décrit dans DEPLOIEMENT.md, mais le code n'avait jamais tourné sur PostgreSQL |

### Ce qui a été livré

- **`docker-compose.yml` refait** :
  - PostgreSQL 16, comme Neon en production ;
  - l'API sur le profil `postgres`, comme sur Render ;
  - l'interface servie par nginx ;
  - une seule commande pour tout lancer.
  - Le mot de passe de la base est obligatoire.
  - Les services redémarrent seuls.
  - L'API est plafonnée à 1 Go et n'est publiée que sur la machine elle-même ; la base n'est pas publiée du tout.
- **Image de l'API** :
  - dépendances dans une couche à part, téléchargées avec trois essais ;
  - utilisateur sans privilège ;
  - mémoire de la JVM réglée sur le conteneur ;
  - `.dockerignore`.
- **Image de l'interface** :
  - Node 24 et nginx stable ;
  - en-têtes de sécurité et politique de sécurité du contenu (CSP) ;
  - `index.html` jamais mis en cache.
- **Documentation** :
  - DEPLOIEMENT.md, partie 6 « serveur avec Docker » : installation, vérification, sauvegarde et restauration, mise à jour, HTTPS ;
  - README du dépôt ;
  - `.env.example` à jour.
- `docker-compose-mysql.yml` et le profil `dev`, inutilisables, sont retirés.

### Règles vérifiées

| Règle | Résultat |
|---|---|
| Compose lancé sans `POSTGRES_PASSWORD` | Refusé, avec le message « copier .env.example en .env et le renseigner » |
| Base de données | Non publiée hors du réseau Docker |
| API | Publiée sur 127.0.0.1 seulement ; utilisateur `smartfleet` (uid 100), pas root |
| Mémoire de l'API | Plafond 1 Go, tas Java 768 Mo ; 330 à 450 Mo mesurés en service |
| Arrêt brutal de l'API | Redémarrée par Docker, de nouveau « healthy » |
| `docker compose down` puis `up` | Données conservées (volume) |
| Mise à jour (`up -d --build`) | 80 s, dépendances non retéléchargées (première construction : 9 min 33) |
| Image de l'API seule, sans base, port imposé (`PORT=10000`, comme Render) | Démarre sur H2, santé UP |
| Fuseau horaire | Conteneurs en UTC, l'heure d'Abidjan : aucun décalage sur « aujourd'hui » |

### Tests automatisés

| Suite | Avant | Après | Résultat |
|---|---|---|---|
| Backend sur H2 (`mvnw test`) | 206 | 212 | 212 réussis, 0 échec |
| Backend sur **PostgreSQL 16** | jamais exécuté | 206 | 206 réussis, 0 échec |
| Frontend (`vitest run`) | 98 | 99 | 99 réussis, 0 échec |
| Vérifications HTTP de la pile déployée | — | 23 | 23 réussies |
| Typage, build | OK | OK | aucune erreur |
| Lint | 1 avertissement | 1 avertissement | inchangé, hors module |

- **Suite backend sur PostgreSQL** : la suite complète a tourné sur un conteneur PostgreSQL 16 jetable. La base a bien reçu le trafic (2 412 lignes écrites). Les deux tests de concurrence y passent : les verrous fonctionnent sur le moteur de production (point O22).
- **`reports.test.ts`** (+1) : le script de la page imprimable doit correspondre au hash autorisé par nginx. Contre-épreuve : avec un hash faux, le test échoue.
- **`EnumCheckConstraintUpgraderTest`** (+6) : lecture et mise à jour des contraintes d'énumération (I15), réponse d'erreur selon la contrainte refusée (I16). La suite sur PostgreSQL a tourné avant ces deux corrections ; les six tests ajoutés ne touchent pas la base, et le cas PostgreSQL est couvert par l'essai de mise à jour ci-dessous.

### Recette de la pile Docker

Sur ce poste, avec un mot de passe généré pour l'occasion :

1. **Construction** :
   - l'image d'origine de l'API échoue : téléchargement Maven coupé en route (I3) ;
   - la nouvelle se construit en 9 min 33, dont 8 min 46 de dépendances, obtenues au premier essai.
2. **Démarrage** : l'interface reste « unhealthy » alors que le site répond (I4). Corrigé, puis les trois services sont « healthy ».
3. **23 vérifications HTTP à travers nginx** :
   - page d'accueil et liens directs (`/planning`, `/conducteur/depart`) ;
   - en-têtes de sécurité sur les pages, les fichiers et l'API ;
   - cache d'un an sur les fichiers JS compressés, aucun cache sur `index.html` ;
   - 404 sur une image absente ;
   - connexion acceptée, mauvais mot de passe refusé ;
   - 8 engins, 5 opérateurs, disponibilités ;
   - **8 créations simultanées sur PostgreSQL : 1 mission, 7 refus 409, aucune erreur serveur**.
4. **Dans les conteneurs** :
   - profil `postgres` actif ;
   - 9 tables créées par Hibernate dans PostgreSQL ;
   - aucune exception dans le journal.
   - Le tas Java atteignait 6 Go sans plafond (I6) : corrigé, puis vérifié.
5. **Chef de projet, navigateur** :
   - 13 écrans parcourus sous la politique de sécurité : aucune violation ;
   - le script d'impression des rapports est autorisé ; tout autre script en ligne est bloqué.
6. **Parcours complet sur la pile déployée** :
   - mission MS-0002 créée avec l'assistant ;
   - départ puis retour par l'opérateur sur téléphone (375 × 812) ;
   - validation par le chef de projet ;
   - mission clôturée, engin de nouveau disponible.
7. **Page d'accueil publique, déconnecté** : 9 images chargées, aucune violation.
8. **Sauvegarde et restauration** :
   - sauvegarde, modification d'un engin et suppression de lignes du journal, restauration : état d'avant retrouvé ;
   - rejouées ensuite sous PowerShell avec les commandes de DEPLOIEMENT.md telles quelles.
9. **Résistance** :
   - `down` puis `up` : missions conservées ;
   - processus Java arrêté : redémarrage automatique.
10. **Mise à jour** : `up -d --build` en 80 s.
11. **Nettoyage** : pile, volume et conteneurs d'essai supprimés après la recette.

### Mise à jour de la base en ligne

L'API et l'interface en ligne (Render et Vercel) servent la branche `main`,
installée en septembre : aucun des sept modules n'y est encore. Render et
Vercel redéploient `main` à chaque fusion. La première version qui arrivera en
ligne démarrera donc sur une base créée par l'ancien code, avec ses données.
La suite de tests ne peut pas le voir : elle part toujours d'une base vide.

Essai sur un PostgreSQL 16 jetable :

1. L'API de `main` démarre sur la base vide : elle crée son schéma et le jeu
   d'essai (7 comptes, 8 engins, 5 opérateurs).
2. L'API de cette branche démarre sur la même base, sans erreur. Trois
   écritures échouent pourtant (I15), avec la réponse « réessayez » (I16) :
   - création d'un compte DG ;
   - modification d'un engin ;
   - saisie d'une dépense.
3. Après correction, sur la même base (les échecs n'avaient rien écrit) :
   - au démarrage, deux contraintes sont mises à jour : rôles des comptes et
     types d'événements du journal ;
   - compte DG créé, puis connecté ; engin modifié ; dépense saisie puis
     supprimée. Les nouveaux événements figurent au journal ;
   - second démarrage : rien à mettre à jour.
4. Base, API et copie de `main` supprimées après l'essai.

### Anomalies corrigées

| # | Anomalie | Correction |
|---|---|---|
| I1 | **Compose MySQL inutilisable** : image `mysql:8.0-alpine` inexistante ; migrations jouées deux fois (montées dans la base et passées par Flyway) et décalées du code (O14) ; port 8080 au lieu de 9090 ; profil `prod` inexistant ; dialecte `MySQL8Dialect` retiré d'Hibernate ; interface sur le port 3000 alors que nginx écoute sur 80 ; secrets en clair | Retiré. Le compose principal passe sur PostgreSQL, le moteur de la production |
| I2 | **Le code n'avait jamais tourné sur PostgreSQL**, la base de la production : tests et compose sur H2 | Compose sur PostgreSQL ; suite complète passée sur PostgreSQL 16 |
| I3 | **Construction de l'API fragile** : un téléchargement coupé faisait tout échouer (constaté), et chaque essai retéléchargeait toutes les dépendances. Docker recevait aussi `target/` (jar de 150 Mo) et la base H2 locale | Couche de dépendances, trois essais, `.dockerignore`. Mise à jour en 80 s |
| I4 | **L'interface n'était jamais « healthy »** : la sonde visait `localhost`, qui désigne l'adresse IPv6 `::1` dans le conteneur, où nginx n'écoute pas. Présent dans le compose d'origine | Sondes sur 127.0.0.1 |
| I5 | API exécutée en root dans le conteneur | Utilisateur dédié ; l'image seule démarre toujours |
| I6 | Aucun plafond de mémoire : la JVM se réservait 6 Go sur les 8 de la machine | Plafond 1 Go, tas réglé sur le conteneur |
| I7 | `index.html` pouvait rester en cache : écran blanc après une mise à jour | `Cache-Control: no-cache` |
| I8 | Aucun en-tête de sécurité ; version de nginx affichée ; deux en-têtes `Cache-Control` sur les fichiers | En-têtes, politique de sécurité du contenu (testée), version masquée. Un script injecté ne peut ni s'exécuter ni envoyer le jeton de session ailleurs |
| I9 | Aucune politique de redémarrage : après une panne ou un redémarrage du serveur, l'application restait arrêtée | `restart: unless-stopped`, vérifié |
| I10 | API publiée sur toutes les interfaces, joignable sans passer par nginx | Publiée sur 127.0.0.1 |
| I11 | Aucune procédure de sauvegarde (CDC §7) | Procédure documentée, testée sous bash et PowerShell |
| I12 | Node 20, plus maintenu depuis avril 2026, dans l'image de l'interface | Node 24, comme le poste de développement ; nginx stable |
| I13 | Profil `dev` qui ne démarre pas (point O3) | Retiré : `dev` reprend la configuration par défaut, qui fonctionne |
| I14 | Documentation fausse ou absente : README vide ; DEPLOIEMENT.md citait cinq migrations « écrites » et omettait le compte DG ; `.env.example` annonçait un compose sans fichier `.env` | Réécrite et alignée |
| I15 | **La mise à jour de la version en ligne aurait cassé trois fonctions.** Sur une base créée par `main`, PostgreSQL n'accepte que les valeurs d'énumération connues à la création des tables : il refuse le rôle DG et les six nouveaux événements du journal (modification, retrait, remise au parc et suppression d'engin ; saisie et suppression de dépense). Le journal s'écrit dans la transaction de l'opération : l'opération entière échouait. Le mode `update` d'Hibernate ne retouche jamais ces contraintes. Trouvée pendant la revue finale | Au démarrage, sur PostgreSQL, toute contrainte d'énumération incomplète est remplacée par une contrainte à jour, dans une transaction ; les valeurs déjà permises restent permises. Essai de bout en bout, 5 tests |
| I16 | Toute contrainte refusée par la base répondait 409 « Un autre enregistrement a eu lieu au même moment… réessayez » : I15 passait pour un incident passager, sans erreur au journal | Seule une valeur unique déjà prise (deux enregistrements simultanés) garde cette réponse ; les autres contraintes donnent une erreur 500 tracée avec sa cause. 1 test |

Points levés :

- **O1** : déploiement Docker vérifié.
- **O2** : compose MySQL retiré.
- **O3** : profil `dev` retiré.
- **O14** : plus aucun déploiement n'utilise les migrations MySQL ; le besoin restant devient O24.
- **O22** : verrous vérifiés sur PostgreSQL, le moteur de production.

### Points ouverts

| # | Point | Suite prévue |
|---|---|---|
| O24 | **Schéma non versionné** : Hibernate le complète au démarrage (`update`), sans trace ni retour arrière. Les migrations `V001`-`V007`, écrites pour MySQL, sont obsolètes | Migration de base PostgreSQL avec Flyway et validation du schéma, avant une exploitation réelle. I15 montre le risque ; sa correction n'est qu'une solution d'attente |
| O25 | Le compose sert l'application en HTTP. Render et Vercel fournissent le HTTPS ; un serveur à soi exposé sur Internet doit passer par un proxy TLS (CDC §7) | À l'installation, selon l'hébergement retenu |
| O26 | L'interface sur Vercel n'a ni en-têtes de sécurité ni CSP (`vercel.json`) ; non vérifiable depuis ce poste | À ajouter une fois l'adresse de l'API connue |
| O27 | Version en ligne en retard : l'API (Render) et l'interface (Vercel) servent `main` de septembre, sans les sept modules. Vercel construit un aperçu de chaque PR, réservé aux membres du projet Vercel | Fusionner les PR dans `main` ; sauvegarder la base en ligne avant, puis vérifier au premier démarrage les lignes « Contrainte … mise a jour » du journal |
| O28 | Le logo pèse 858 Ko et se charge sur chaque page (icône de l'onglet) : lourd sur une connexion mobile | Le recompresser (quelques dizaines de Ko) |
| O29 | Le format du journal de l'API omet le niveau : impossible de filtrer les erreurs | Ajouter `%level` au format |
| O30 | Les sauvegardes ne sont pas planifiées automatiquement (procédure documentée) | Tâche planifiée à l'installation, copie hors du serveur |

---

## Module 8 — Schéma versionné (branche `feat/schema-versionne`)

Branche construite sur celle du rapport final (PR #8). Lève le point O24.

Jusqu'ici, Hibernate créait et complétait le schéma au démarrage (mode
`update`), en ligne comme avec Docker. Il n'en restait aucune trace, et aucun
retour arrière n'était possible. Une colonne supprimée du code restait en
base, et les listes de valeurs permises n'étaient jamais mises à jour (I15,
corrigée provisoirement au module 7). Les migrations `V001`-`V007`, écrites
pour MySQL, n'étaient jouées nulle part.

### Ce qui a été livré

- **Flyway actif avec le profil `postgres`** (Render, Docker). Hibernate ne fait
  plus que valider : si une entité ne correspond plus à la base, l'API refuse
  de démarrer au lieu de modifier la base en silence.
- **Migration `V1__schema_initial.sql`** : le schéma qu'Hibernate produit pour
  les entités actuelles, écrit pour pouvoir être joué sur une base qui existe
  déjà. Elle amène au même état les trois sortes de bases rencontrées :
  - base vide ;
  - base de la version en ligne, créée par `main` : il lui manque la table des
    dépenses, 14 colonnes d'engin et des valeurs permises (rôle DG, six
    événements du journal) ;
  - base créée par Hibernate avec le code actuel (pile Docker du module 7).
- **Base existante sans historique Flyway** : inscrite en version 0, puis elle
  reçoit `V1`. Avec le réglage par défaut, `V1` aurait été sautée, et la
  validation aurait échoué sur la base en ligne.
- **Correctif provisoire de I15 retiré** : les valeurs permises appartiennent
  maintenant aux migrations. La réponse d'erreur corrigée en I16 est gardée.
- `JPA_DDL_AUTO` est retiré du compose et de `render.yaml` ; il ne règle plus
  que la base H2 de développement.
- **Migrations MySQL `V001`-`V007` supprimées** (l'historique git les garde).
- **Documentation** :
  - DEPLOIEMENT.md : fonctionnement, première mise à jour d'une base
    existante, règle pour modifier une entité ;
  - README ;
  - `.env.example`.

### Comment le schéma de référence a été établi

1. Sur un PostgreSQL 16 jetable, l'API de `main` a créé une base avec son jeu
   d'essai (comme la base en ligne), et l'API de cette branche une seconde
   base.
2. La comparaison des deux schémas (`pg_dump`) ne montre que des ajouts :
   - la table des dépenses, avec ses index et ses clés ;
   - 14 colonnes d'engin, toutes facultatives ;
   - trois contraintes d'engin ;
   - des valeurs dans deux listes permises.
3. `V1`, jouée à la main sur une base vide, sur la base de `main` et sur une
   copie de la base de la branche : les trois schémas obtenus sont identiques
   à celui d'Hibernate.

### Tests automatisés

| Suite | Avant | Après | Résultat |
|---|---|---|---|
| Backend (`mvnw test`, Docker présent) | 212 | 212 | 212 réussis, 0 échec |
| Frontend (`vitest run`) | 99 | 99 | aucun fichier de l'interface modifié |

Le nombre de tests de l'API ne bouge pas : 6 tests du correctif provisoire de
I15 sont retirés, 2 tests de la réponse d'erreur (I16) et 4 tests PostgreSQL
sont ajoutés.

**`PostgresSchemaMigrationTest`** (4 tests sur un PostgreSQL 16 lancé par
Testcontainers ; sans Docker, la classe est ignorée) :

- l'application démarre avec son vrai profil `postgres` : Flyway, validation,
  puis le jeu d'essai (8 comptes, dont le DG) ;
- la base vide migrée est identique au schéma que décrivent les entités :
  colonnes (type, longueur, nullité), contraintes, index ;
- **base de la version en ligne** (`db/legacy/main-2026-09.sql` : schéma de
  `main` et son jeu d'essai, plus une mission clôturée avec son plein, ses
  contrôles, une intervention et son journal) :
  - même schéma après migration ;
  - toutes les lignes conservées ;
  - le rôle DG et l'événement `VEHICLE_UPDATED`, refusés avant, sont acceptés ;
- **base créée par Hibernate** : adoptée, même schéma.

Contre-épreuve : un rôle ajouté à l'énumération Java sans migration fait
échouer 3 de ces tests, qui désignent la contrainte `users_role_check`. La
validation d'Hibernate, elle, ne l'aurait pas vu.

Pendant l'écriture des tests, un écart de nommage est apparu. Hibernate nomme
les contraintes d'unicité `uk…` quand il modifie une base, mais laisse
PostgreSQL les nommer `…_key` dans un script. Les bases en service portent les
noms `uk…`, que la migration reprend ; le test compare ces contraintes par leur
contenu.

### Recette

1. **Image Docker de l'API** : la première construction a échoué, hors du
   code. Le conteneur de construction ne résolvait plus l'adresse de Maven
   Central (`Name or service not known`) et les trois essais ont été épuisés ;
   le troisième a duré environ 7 heures, le poste s'étant mis en veille.
   Reconstruite ensuite : dépendances en 2 min 32.
2. **Mise à jour de la base en ligne, rejouée** :
   - base créée par l'API de `main` avec son jeu d'essai, sauvegardée ;
   - API de cette branche lancée dessus, avec `JPA_DDL_AUTO=update` dans
     l'environnement comme Render peut l'avoir gardé : sans effet ;
   - Flyway inscrit la base en version 0 puis applique `V1` en 0,25 s ;
     Hibernate valide sans rien modifier ;
   - 7 comptes et 8 engins conservés ; compte DG créé, engin modifié, dépense
     saisie puis supprimée ;
   - second démarrage : « Schema "public" is up to date. No migration
     necessary. »
3. **Pile Docker sur un volume neuf** :
   - les trois services sont « healthy » ;
   - Flyway crée le schéma (migration 1 seule, sans version 0) ;
   - jeu d'essai créé, compte DG compris ;
   - connexion DG à travers nginx : 8 engins visibles.
4. **Nettoyage** : pile, volume, base jetable et copie de `main` supprimés.

### Anomalies corrigées

| # | Anomalie | Correction |
|---|---|---|
| M1 | **Schéma non versionné** (O24) : Hibernate modifiait la base de production à chaque démarrage, sans trace ; une valeur ajoutée à une énumération y était refusée (I15) | Flyway et validation ; migration `V1` vérifiée sur les trois sortes de bases ; contrôle automatique des oublis de migration |
| M2 | Flyway ne pouvait pas fonctionner sur PostgreSQL : depuis Flyway 10, chaque moteur demande son module (`flyway-database-postgresql`), absent du `pom.xml`. Activer Flyway tel quel aurait empêché l'API de démarrer | Module ajouté |

Point levé : **O24**.

### Points ouverts

| # | Point | Suite prévue |
|---|---|---|
| O35 | La table des missions n'a pas d'index sur l'engin, l'opérateur ni les dates, que lit chaque contrôle de chevauchement. Sans effet au volume actuel | Nouvelle migration le jour où le nombre de missions le demande |

---

## Module 9 — Comptes et sécurité avant ouverture (branche `feat/comptes-securite`)

Les points à régler « avant d'ouvrir l'application aux utilisateurs » de la
synthèse (O11, O26, O34), plus ce que leur examen a fait apparaître sur les
sessions, la connexion et l'inscription.

### Ce qui a été livré

**Gestion des comptes (écran Utilisateurs, administrateur).**
- Colonne État (actif, désactivé) et mention « Mot de passe public » pour les
  comptes qui ont encore le mot de passe du jeu d'essai, avec un bandeau qui
  les liste.
- **Désactiver / Réactiver** : un compte désactivé ne se connecte plus et ses
  sessions ouvertes se ferment sur-le-champ ; son historique reste.
- **Mot de passe** : l'administrateur en fixe un nouveau (oubli, compte de
  démonstration) ; les sessions de la personne se ferment.
- **Supprimer** : seulement un compte sans historique. Son propre compte ne se
  désactive, ne se réinitialise ni ne se supprime ici ; le dernier
  administrateur actif est protégé.

**Mon mot de passe** (Paramètres, et Profil sur l'écran opérateur) : changement
avec le mot de passe actuel ; les autres sessions du compte se ferment, celle
en cours reste.

**Sessions en base** (table `user_sessions`, migration `V2`) : seule
l'empreinte SHA-256 du jeton est gardée ; 12 heures de validité
(`SESSION_HOURS`) ; elles survivent aux redémarrages et à la mise en veille de
Render. L'interface ramène à l'écran de connexion, avec un message, dès que le
serveur refuse la session, et « Déconnexion » ferme la session sur le serveur.

**Connexion** : 5 mots de passe erronés en 15 minutes sur une même adresse
suspendent la connexion à cette adresse 15 minutes (réponse 429), que le compte
existe ou non. Un compte désactivé n'est signalé qu'après le bon mot de passe.

**Inscription libre fermée par défaut** (`REGISTRATION_ENABLED`) : le CDC
prévoit des comptes individuels configurés pour l'entreprise (§7.2, §10).
L'écran de connexion et la page d'accueil n'affichent plus « S'inscrire »,
et la page d'inscription explique à qui demander un compte. Les opérateurs se
créent toujours depuis l'écran Opérateurs.

**Jeu d'essai et premier administrateur** :
- `render.yaml` passe `SEED_ENABLED` à `false` ;
- sur une base sans administrateur actif, celui de `ADMIN_EMAIL` et
  `ADMIN_PASSWORD` est créé au démarrage ; ces valeurs sont ignorées ensuite ;
- les raccourcis vers les comptes de démonstration de l'écran de connexion ne
  s'affichent plus que si le serveur tourne avec son jeu d'essai
  (`GET /api/auth/options`) ;
- au démarrage, le journal nomme les comptes actifs qui ont encore leur mot de
  passe public, quand le jeu d'essai est coupé ;
- DEPLOIEMENT.md donne la procédure pour la base en ligne, qui a été créée avec
  le jeu d'essai.

**En-têtes de sécurité sur Vercel** (`vercel.json`) : les mêmes que le nginx
de la pile Docker, à une différence près (`connect-src 'self' https:`, l'API
étant sur Render). Un test de l'interface garde les deux fichiers alignés.

**Journal** : quatre événements de plus (compte désactivé, réactivé, mot de
passe changé, mot de passe réinitialisé), et les échecs de connexion y
arrivent enfin (K9).

### Tests automatisés

| Suite | Avant | Après | Résultat |
|---|---|---|---|
| Backend (`mvnw test`, Docker présent) | 212 | 241 | 241 réussis, 0 échec |
| Frontend (`vitest run`) | 99 | 111 | 111 réussis |

Nouveaux tests de l'API :

- **`AccountSecurityApiTest`** (18 tests, application complète) :
  - sessions : gardées en base sous forme d'empreinte, refusées une fois
    expirées, fermées à la déconnexion et à la désactivation du compte ;
  - connexion : suspendue après 5 échecs, de la même façon pour une adresse
    inconnue ; compte désactivé signalé seulement avec le bon mot de passe ;
    mot de passe de plus de 72 octets refusé sans erreur 500 ;
  - inscription fermée par défaut, et `GET /api/auth/options` qui le dit ;
  - « Mon mot de passe » : ferme les autres sessions, pas celle en cours ;
  - administration : désactiver puis réactiver, réinitialiser, suppression
    avec et sans historique, son propre compte, dernier administrateur,
    mention « mot de passe public ».
- **`LoginAuditTest`** (1 test, hors transaction de test) : un échec de
  connexion arrive bien au journal (K9).
- **`LoginAttemptGuardTest`** (3 tests) : suspension de 15 minutes après
  5 échecs, échecs trop espacés qui ne s'additionnent pas, compteur remis à
  zéro par une connexion réussie.
- **`AdminBootstrapTest`** (3 tests) : premier administrateur créé, rien de
  fait si un administrateur actif existe, rien de créé avec des variables
  incomplètes, un mot de passe court ou une adresse déjà prise.
- **`RoleMatrixApiTest`** : 4 routes de plus, soit 52.
- **`PostgresSchemaMigrationTest`** : la migration `V2` est jouée sur les trois
  sortes de bases (neuve, version en ligne, créée par Hibernate), avec le même
  schéma à l'arrivée.

Nouveaux tests de l'interface :

- **`accounts.test.ts`** (10 tests) : règles de mot de passe, actions permises
  sur chaque ligne de l'écran Utilisateurs, retour à la connexion quand le
  serveur refuse la session, pas de fausse fin de session après un mot de
  passe erroné, déconnexion qui ferme la session sur le serveur, requêtes
  parallèles refusées (K12).
- **`deployHeaders.test.ts`** (2 tests) : `vercel.json` et le nginx de la pile
  Docker gardent les mêmes en-têtes de sécurité.

**Contre-épreuve** : sans la correction K9, le test `LoginAuditTest` échoue
(aucun échec de connexion au journal) ; avec, il passe.

### Recette

Faite avec le paquet de l'API (`mvnw package`) sur un PostgreSQL 16 jetable,
et l'interface construite (`npm run build`) servie par un petit serveur local
qui imite Vercel : mêmes en-têtes que `vercel.json`, requêtes `/api` relayées
vers l'API.

1. **Trois démarrages de l'API**, pour les trois situations de déploiement :
   - base neuve, jeu d'essai actif : Flyway applique les migrations 1 et 2 ;
     le journal annonce 8 comptes de démonstration ;
   - même base, jeu d'essai coupé, comme la base en ligne après la fusion :
     aucune migration ; le journal nomme les 8 comptes encore ouverts avec
     leur mot de passe public ; `GET /api/auth/options` répond inscription
     fermée, pas de démonstration ;
   - base vide, jeu d'essai coupé, `ADMIN_EMAIL` et `ADMIN_PASSWORD` remplis,
     comme un déploiement neuf sur Render : migrations 1 et 2, administrateur
     créé et seul compte de la base, sans mention « mot de passe public » ;
     `admin@smartfleet.com` est refusé (401).
2. **Accueil, connexion, inscription** (jeu d'essai coupé) : plus de
   « S'inscrire » sur l'accueil, dont le bouton principal mène à la
   connexion ; ni raccourcis de démonstration ni lien d'inscription sur
   l'écran de connexion, qui renvoie vers l'administrateur ; `/register`
   explique que l'inscription en ligne est fermée.
3. **Utilisateurs** (administrateur) :
   - bandeau des 8 comptes exposés, mention sur chaque ligne ;
   - nouveau mot de passe pour le DG : sa mention disparaît, le bandeau passe
     à 7 comptes ;
   - désactivation du chef de projet, après confirmation : la session qu'il
     avait ouverte à côté est refusée sur-le-champ (401) ; sa reconnexion est
     refusée avec « Compte désactivé » (403), mais un mauvais mot de passe ne
     reçoit qu'un refus ordinaire (401).
4. **Fin de session** : le mot de passe de l'administrateur est changé depuis
   une autre session. Au chargement suivant, le navigateur revient à l'écran
   de connexion avec « Votre session a pris fin ».
5. **Paramètres → Mon mot de passe** : un mot de passe actuel erroné est refusé
   avec un message, sans déconnecter ; avec le bon, « Mot de passe changé. Vos
   autres sessions ont été fermées. » et la session en cours reste ouverte.
6. **Déconnexion** : la session disparaît de la table `user_sessions`.
7. **Profil opérateur** sur un écran de téléphone (375 × 812) : la carte « Mon
   mot de passe » s'affiche sous la fiche.
8. **Console du navigateur** : aucune violation de la politique de sécurité
   (CSP). Seules erreurs : les refus attendus (401 après la fin de session,
   400 pour le mot de passe actuel erroné).
9. Deux défauts trouvés pendant la recette (K12, K13), corrigés, puis le
   parcours refait : la déconnexion voulue n'affiche plus le message de fin de
   session, et la liste des comptes garde son ordre après une modification.
10. **Nettoyage** : API, serveur local et base jetable arrêtés et supprimés.

### Anomalies corrigées

| # | Anomalie | Correction |
|---|---|---|
| K1 | **Comptes impossibles à retirer** (O11) : aucun écran pour désactiver ou supprimer un compte ; l'API laissait supprimer son propre compte et le dernier administrateur ; supprimer un compte qui avait un historique répondait 500 | Désactivation et réactivation, suppression protégée (son compte, dernier administrateur, historique : 409 avec explication) |
| K2 | **Sessions en mémoire** : effacées à chaque redémarrage de l'API, donc à chaque réveil de Render après 15 minutes sans visite ; aucune expiration ; un compte désactivé gardait ses sessions | Sessions en base, 12 heures, fermées à la désactivation et au changement de mot de passe |
| K3 | L'interface n'était pas prévenue de la fin d'une session : l'utilisateur restait sur des écrans en erreur jusqu'au rechargement (le second client d'API n'avait aucun destinataire pour ce signal). « Déconnexion » n'appelait pas le serveur | Retour à l'écran de connexion avec un message ; la déconnexion ferme la session côté serveur |
| K4 | **Inscription ouverte à tous** : n'importe quel visiteur obtenait un compte d'opérateur, proposé ensuite sur les affectations | Fermée par défaut, réglable ; liens retirés de l'accueil et de la connexion |
| K5 | **Mots de passe du jeu d'essai publiés en ligne** (O34) : l'écran de connexion les proposait en un clic ; `render.yaml` gardait `SEED_ENABLED=true`, faute d'autre moyen d'avoir un premier compte | Raccourcis affichés seulement en démonstration ; premier administrateur depuis l'environnement ; comptes exposés signalés à l'écran et au journal |
| K6 | Aucun moyen de changer son mot de passe, ni pour l'administrateur d'en fixer un nouveau : un mot de passe provisoire ou de démonstration restait en place | « Mon mot de passe » pour tous ; réinitialisation par l'administrateur |
| K7 | Connexion sans limite d'essais : un script pouvait essayer des milliers de mots de passe sur un compte | Suspension de 15 minutes après 5 échecs |
| K8 | La connexion révélait quelles adresses ont un compte : « Compte désactivé » avant même de vérifier le mot de passe, et une réponse plus rapide pour une adresse inconnue (aucun calcul BCrypt) | Mot de passe vérifié d'abord ; même calcul pour une adresse inconnue |
| K9 | **Échecs de connexion jamais journalisés** : le refus annulait la transaction, et l'inscription au journal avec | Le refus ne l'annule plus (contre-épreuve faite) |
| K10 | Un mot de passe de plus de 72 octets (limite de BCrypt) faisait répondre 500 à la création comme à la connexion | 400 clair à la création, simple refus à la connexion |
| K11 | **Interface Vercel sans en-têtes de sécurité** (O26) | Mêmes en-têtes que nginx, testés |
| K12 | Après une fin de session, une déconnexion voulue affichait plus tard « Votre session a pris fin » : les requêtes parties ensemble revenaient toutes refusées, et chacune reposait la marque que l'écran de connexion venait de lire. Trouvé en recette | La fin de session n'agit qu'une fois ; la déconnexion efface la marque ; 2 tests |
| K13 | L'écran Utilisateurs changeait d'ordre à chaque modification : l'API rend les comptes dans l'ordre de stockage, et PostgreSQL range une ligne modifiée à la fin. Le compte qu'on venait de désactiver sautait en bas de liste. Trouvé en recette | Liste triée par nom |

### Points levés

O11, O26 et O34 (pour la partie code : la procédure reste à appliquer sur la
base en ligne après la fusion, voir DEPLOIEMENT.md).

### Points ouverts

| # | Point | Suite prévue |
|---|---|---|
| O36 | Aucun envoi de courriel : un mot de passe oublié passe par l'administrateur, qui en fixe un nouveau et le communique | Réinitialisation par lien envoyé par courriel, si un service d'envoi est retenu |
| O37 | La politique de sécurité de Vercel autorise les appels vers toute adresse HTTPS, l'adresse de l'API n'étant pas encore fixée | La restreindre à l'adresse de l'API (DEPLOIEMENT.md, partie 3) |

---

## Modules 10 à 12 — Finalisation du CDC (branche `claude/finalisation-cdc`)

Les points du cahier des charges encore ouverts après le module 9. La branche
part de `feat/comptes-securite`.

### Ce qui a été livré

**Module 10 — Annulation et réaffectation (CDC §5.3 ; O7, O19, O35).**
- Avant le départ, le chef de projet change l'engin, l'opérateur, ou les deux
  ensemble. Mêmes contrôles qu'à la création : disponibilité, habilitation,
  chevauchement.
- Annulation avec motif obligatoire. L'engin et l'opérateur sont libérés, sauf
  s'ils sont attendus sur une autre mission ; la mission reste dans l'historique.
- Budget facultatif. Migration `V3`, avec les index de la table des missions.

**Module 11 — Frais de terrain (CDC §5.5 ; O12, O13, O17, O31).**
- Écran **Frais** de l'opérateur : pleins et dépenses, sur sa propre mission et
  tant qu'elle est ouverte. Laisser l'opérateur saisir les dépenses est un choix
  fait ici, à confirmer avec le client.
- Un plein porte sa date et son compteur ; les rapports se fondent sur cette
  date. Suppression par le chef de projet, inscrite au journal. Migration `V4`.
- Page d'accueil ramenée aux fonctions existantes ; `auditStore` retiré.

**Module 12 — Alertes, exploitation, documentation (CDC §5.6, §7.1, §10 ; O6,
O21, O28, O29, O30, O32, O33).**
- L'alerte de retard dit ce qui manque : départ, retour ou validation. Elle
  devient urgente si l'engin est attendu sur une mission qui part sous 2 jours.
- Nouvelle alerte : mission à venir dont l'engin est immobilisé.
- Service `backup` du compose : une sauvegarde par jour, vérifiée, gardée 14 jours.
- Écrans chargés à la demande : 557 Ko en un fichier → 240 Ko au premier
  chargement. Logo de 858 à 184 Ko. Niveau et origine dans le journal.
- `GUIDE_UTILISATION.md` ; `DOCUMENTATION.html` réécrite.

### Tests automatisés

266 tests API, 122 tests interface, tous réussis, aucun ignoré (migrations sur
PostgreSQL 16 comprises). `npm run lint` et la construction passent sans
avertissement.

### Recette

API et base PostgreSQL 16 neuve (service `db` du compose), interface construite
pour la production, pilotées dans Chromium par un script.

| Essai | Résultat |
|---|---|
| Remplacer l'engin d'une mission à venir | OK après correction de A5 |
| Annuler avec motif | OK, mission « Annulée », motif affiché |
| Opérateur, écran de 375 × 812 : départ, plein, dépense, retour | OK, sans débordement horizontal |
| Validation du retour | OK, mission clôturée, coût réel et consommation justes (60 L pour 300 km : 20 L/100 km) |
| Retour en retard, engin attendu le lendemain ; engin immobilisé | Deux alertes urgentes, missions nommées |
| Direction générale | Aucun bouton d'action sur la mission |
| Sauvegarde, puis restauration dans une seconde base | Mêmes nombres de missions, de pleins et d'événements |
| Erreurs du navigateur ou de l'API sur le parcours | Aucune |

Non vérifié : construction des images Docker de l'API et de l'interface avec ces
changements ; mise à jour de la base en ligne.

### Anomalies corrigées

| # | Anomalie | Correction |
|---|---|---|
| A1 | Une mission ne pouvait être ni annulée ni changée depuis l'écran (O19) | Deux actions sur la fiche de mission |
| A2 | Budget obligatoire à la création, et refusé à 0 | Facultatif |
| A3 | La fiche d'un engin pouvait présenter une mission à venir comme la mission en cours | Mission qui roule d'abord, puis celle à contrôler |
| A4 | La fiche de mission comparait les compteurs avant le départ, ou après une autre mission | Écarts calculés sur les relevés de la mission |
| A5 | La réaffectation répondait 500 dès que l'opérateur avait un compte : `User` et `Driver` s'incluaient l'un l'autre dans `hashCode`. Trouvé en recette, les tests n'utilisant que des opérateurs sans compte | Relation exclue ; test avec un compte |
| E1 | **Un opérateur pouvait imputer un plein à la mission d'un autre** par l'API ; l'auteur n'était pas journalisé | Appartenance vérifiée, auteur au journal |
| E2 | Le compteur saisi avec un plein n'était pas enregistré par le serveur | Colonne ajoutée |
| E3 | L'écran Carburant se fermait même si le serveur refusait le plein | Il reste ouvert avec le motif |
| E4 | L'opérateur n'avait aucun écran pour saisir un plein | Écran Frais |
| E5 | La consommation comptait des missions sans aucun plein, donc trop basse | Missions avec plein seulement |
| E6 | Un plein était daté de sa saisie : un oubli rattrapé le mois suivant changeait de mois dans les rapports (O17) | Date du plein |
| T1 | L'alerte de retard ne disait pas ce qui manquait, ni si l'engin était attendu ailleurs (O21) | Titre par étape, mission suivante nommée |
| T2 | Rien ne signalait une mission à venir dont l'engin était entre-temps immobilisé | Nouvelle alerte |
| T3 | « Missions du jour » listait aussi les missions des semaines suivantes | Missions déjà commencées ou prévues ce jour |
| T4 | Sur Vercel, un fichier d'une ancienne version était remplacé par la page d'accueil et gardé en cache un an | Réponse 404, et rechargement automatique de la page |
| T5 | Planning : jours cliquables sur la moitié de la ligne seulement | Ligne entière |

---

## Module 13 — Documents des engins (branche `claude/documents-engins`)

Premier module de la phase 2 (CDC §6, « Gestion documentaire »). Il est hors du
périmètre de la phase 1 : le CDC (§12) prévoit un avenant chiffré à part. La
branche part de `claude/finalisation-cdc`.

### Ce qui a été livré

- Onglet **Documents** de la fiche d'un engin : carte grise, assurance, visite
  technique, autre ; numéro, organisme, dates, fichier joint.
- Échéance obligatoire pour l'assurance et la visite technique.
- Alerte 30 jours avant l'échéance, urgente une fois celle-ci passée. Un document
  renouvelé n'alerte plus, ni un engin retiré du parc.
- Fichiers en base (table à part, migration `V5`) : le disque de Render est
  recréé à chaque déploiement, et la sauvegarde les emporte.
- Fichier de 5 Mo au plus, PDF, JPEG ou PNG, reconnu à son contenu et non à son
  nom. Toujours servi en téléchargement.
- Administrateur et chef de projet saisissent, la direction consulte, l'opérateur
  n'y a pas accès. Ajouts et suppressions sont au journal.

Un document expiré alerte mais **n'empêche pas** l'engin de partir : choix à
confirmer avec le client.

### Tests et recette

278 tests API (12 nouveaux, migrations PostgreSQL comprises) et 126 tests
interface (4 nouveaux), tous réussis.

Recette dans Chromium, sur PostgreSQL 16 et derrière nginx avec la configuration
et les en-têtes de production :

| Essai | Résultat |
|---|---|
| Assurance expirée, puis renouvelée | « Expiré » puis « Remplacé » ; l'alerte disparaît |
| PDF de 4,5 Mo envoyé puis retéléchargé | Identique à l'octet près |
| Page HTML renommée en `.pdf` | Refusée, le formulaire reste ouvert |
| Visite technique sans échéance | Refusée |
| Direction générale | Consulte et télécharge, aucun bouton d'action |
| Écran de 375 px | Pas de débordement de la page ; le tableau défile |

nginx limitait les envois à 1 Mo par défaut : `client_max_body_size` passe à 6 Mo.

---

## Module 14 — Doublons, incidents, entretiens, locations (branche `claude/phase-2`)

Suite de la phase 2 (CDC §6). La branche contient aussi le module 13.

### Doublons

| Cas | Règle |
|---|---|
| Marque, prestataire, chantier, client écrits de plusieurs façons | Une seule orthographe ; `V6` réunit aussi l'existant |
| Plaque ou code ne différant que par un espace ou un tiret | Refusé |
| Opérateur : matricule, email, ou nom et téléphone déjà connus | Refusé |
| Plein ou dépense identique, même facture | Signalé, accepté si confirmé |
| Réparation comptée à l'atelier et en dépense (7 jours d'écart au plus) | Signalé, accepté si confirmé |
| Intervention ou document identique | Refusé |
| Deux contrôles critiques avant réparation | Une seule intervention, complétée |

### Ce qui a été livré

- **Incidents** : signalés par l'opérateur en mission ou par le bureau. La clôture
  de l'intervention règle l'incident, son annulation le rouvre.
- **Entretiens programmés** en kilomètres ou en heures moteur : une seule
  intervention ouverte par échéance, sans immobiliser l'engin.
- **Locations** des engins externes selon l'usage réel. Le relevé est une dépense
  « Location » ; deux relevés d'un engin ne peuvent pas se chevaucher.

Corrigé au passage : annuler une intervention pendant une mission rendait l'engin
« disponible ».

### Tests et recette

300 tests API (22 nouveaux, migrations PostgreSQL comprises) et 134 tests
interface (8 nouveaux), tous réussis. Recette dans Chromium, sur PostgreSQL 16 et
derrière nginx : entretien échu, incident jusqu'à sa clôture, doublons signalés
puis confirmés, relevé de location, consultation par la direction, écran de 375 px.

### Hors de ce module

Suivi GPS (boîtiers et fournisseur à choisir), application mobile hors connexion,
envoi programmé des rapports.

---

## Module 15 — Rapport de clôture et saisie hors connexion (branche `claude/phase-2-suite`)

### Ce qui a été livré

- **Rapport de clôture** (CDC §5.3.1) : les écarts étaient calculés, mais aucun
  rapport n'existait. Il s'imprime depuis la fiche de la mission.
- **Saisie hors connexion** (CDC §6) : application installable sur le téléphone,
  qui s'ouvre sans réseau. Les saisies sont gardées par compte, envoyées dans
  l'ordre, une seule fois. Un départ avec des freins en défaut n'est pas gardé.

Limite : l'heure d'un départ ou d'un retour est celle de l'envoi. Un envoi le
lendemain décale d'un jour l'usage compté pour un engin loué à la journée.

### Tests et recette

142 tests interface (8 nouveaux), tous réussis ; le serveur n'a pas changé.
Recette dans Chromium, réseau coupé, sur PostgreSQL 16 et nginx : application
rouverte, départ, plein et retour saisis sans réseau, puis envoyés seuls au retour
du réseau (mission en contrôle, un seul plein). Non essayé sur un vrai téléphone.

### Reste du CDC §6

| Fonction | Ce qui manque |
|---|---|
| Suivi GPS et télématique | Boîtiers et fournisseur, à choisir par le client |
| Rapports envoyés automatiquement | Une adresse d'envoi et les destinataires |
