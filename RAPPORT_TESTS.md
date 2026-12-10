# Rapport de tests — SmartFleet

Ce rapport suit la recette module par module. Chaque pull request ajoute sa
section : ce qui a été testé, les résultats, les anomalies corrigées et celles
qui restent ouvertes.

Référence fonctionnelle : cahier des charges *SmartFleet GenieSelect
LocaConnecté* (désigné ci-dessous « CDC »).

## Environnement de test

| Élément | Version / réglage |
|---|---|
| Poste | Windows 11 Pro |
| Backend | Java 21.0.11, Spring Boot 4.1, H2 en mode MySQL |
| Frontend | Node 24.14, npm 11.9, Vite 5, Vitest 1.6 |
| Base de recette | base H2 jetable, créée pour la recette puis supprimée |
| Docker | **non installé sur le poste** : le déploiement Docker n'a pas pu être vérifié |

Comptes utilisés : comptes de démonstration du jeu d'essai (administrateur,
gestionnaire, conducteur).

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
