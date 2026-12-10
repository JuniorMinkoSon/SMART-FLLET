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
