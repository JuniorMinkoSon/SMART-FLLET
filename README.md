# SmartFleet

Gestion de flotte d'engins pour Génie Sélect / LocaConnecté : engins,
opérateurs, missions et planning sans double réservation, contrôles de départ
et de retour, maintenance, carburant, dépenses et rapports.

| Dossier | Contenu |
|---|---|
| `smartfleet/` | API Spring Boot 4 (Java 21) |
| `frontend/` | Interface React 18 + Vite, servie par nginx en production |

## Démarrer avec Docker

```bash
cp .env.example .env      # puis renseigner POSTGRES_PASSWORD
docker compose up -d --build
```

L'application répond sur http://localhost:8081. Détails, sauvegarde de la base
et mise en ligne : [DEPLOIEMENT.md](DEPLOIEMENT.md).

## Développer

```bash
cd smartfleet && ./mvnw spring-boot:run     # API sur :9090, base H2 dans smartfleet/data
cd frontend && npm install && npm run dev   # interface sur :5173, /api relayé vers :9090
```

Tests : `./mvnw test` dans `smartfleet/`, `npx vitest run` dans `frontend/`.
Les tests de migration PostgreSQL démarrent une base jetable avec Docker ; sans
Docker, ils sont ignorés.

Schéma de la base : migrations Flyway dans
`smartfleet/src/main/resources/db/migration/postgresql`. Toute modification
d'entité demande une nouvelle migration (voir DEPLOIEMENT.md, « Points connus »).
Résultats et recette module par module : [RAPPORT_TESTS.md](RAPPORT_TESTS.md).

## Documentation

- [GUIDE_UTILISATION.md](GUIDE_UTILISATION.md) : mode d'emploi, profil par profil
- [DEPLOIEMENT.md](DEPLOIEMENT.md) : installation, mise en ligne, sauvegardes
- [DOCUMENTATION.html](DOCUMENTATION.html) : architecture, rôles et routes de l'API

## Comptes de démonstration

Créés au premier démarrage sur une base vide (`SEED_ENABLED=true`) :
`admin@smartfleet.com` / `admin123` (administrateur), `gestion@smartfleet.com`
/ `gestion123` (chef de projet), `conducteur@smartfleet.com` / `conduct123`
(opérateur), `dg@smartfleet.com` / `direction123` (direction générale).

Ces mots de passe sont publics. En service (`SEED_ENABLED=false`, réglage de
`render.yaml`), le premier administrateur vient de `ADMIN_EMAIL` et
`ADMIN_PASSWORD` ; sur une base créée avec ce jeu de départ, changer ces mots
de passe ou désactiver ces comptes depuis l'écran Utilisateurs, qui les signale
([DEPLOIEMENT.md](DEPLOIEMENT.md)).
