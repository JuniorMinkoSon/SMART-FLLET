# Déploiement — SmartFleet

Trois hébergeurs, **tous sur formule gratuite**, chacun pour ce qu'il fait le
mieux :

| Brique | Hébergeur | Ce que coûte la gratuité |
|---|---|---|
| Base PostgreSQL | **Neon** | 0,5 Go, calcul en veille après 5 min d'inactivité |
| API Spring Boot | **Render** | 512 Mo, service endormi après 15 min sans trafic |
| Interface React | **Vercel** | rien de gênant à cette échelle |

Aucune carte bancaire n'est demandée et **aucune de ces formules n'expire** —
c'est précisément pourquoi la base n'est pas hébergée chez Render, dont le
PostgreSQL gratuit est supprimé au bout de 30 jours, données comprises.

Autre possibilité : un serveur à soi (ou un poste pour la recette) avec
Docker, décrite en partie 6. Elle fait tourner la même base PostgreSQL.

Les blueprints sont dans le dépôt (`render.yaml`, `vercel.json`). L'ordre des
trois étapes compte, chacune ayant besoin de la précédente : la base existe
avant l'API qui s'y connecte, et l'API a une adresse avant que l'interface ne
soit construite — celle-ci lit l'adresse **au moment de sa construction**, pas à
l'exécution.

---

## 1. Base de données — Neon

1. [neon.tech](https://neon.tech) → créer un compte → **New project**.
2. Nommer le projet `smartfleet`, choisir la région la plus proche de celle de
   l'API (`Europe (Frankfurt)` va de pair avec le `region: frankfurt` du
   blueprint : une base sur un autre continent ajoute sa latence à chaque
   requête).
3. À la création, Neon affiche la chaîne de connexion. Elle a cette forme :

   ```
   postgresql://smartfleet_owner:MOT_DE_PASSE@ep-xxx-yyy.eu-central-1.aws.neon.tech/smartfleet?sslmode=require
   ```

   En extraire quatre valeurs, à garder sous la main pour l'étape suivante :

   | Variable | Où la lire dans la chaîne |
   |---|---|
   | `POSTGRES_USER` | entre `://` et `:` — ici `smartfleet_owner` |
   | `POSTGRES_PASSWORD` | entre `:` et `@` |
   | `POSTGRES_HOST` | entre `@` et `/` — le `ep-...neon.tech` |
   | `POSTGRES_DB` | après le `/` — ici `smartfleet` |

Il n'y a **rien à créer dans la base** : ni table, ni schéma. L'API s'en charge
au premier démarrage.

---

## 2. API — Render

1. Render → **New** → **Blueprint** → sélectionner le dépôt `SMART-FLLET`.
2. Render lit `render.yaml` et propose `smartfleet-api`, service web Docker
   construit depuis `smartfleet/Dockerfile`.
3. Render demande les valeurs marquées `sync: false` dans le blueprint, celles
   qu'un dépôt ne doit jamais contenir. Coller les quatre relevées à l'étape 1,
   puis `ADMIN_EMAIL` et `ADMIN_PASSWORD` (8 caractères au moins) : l'adresse
   et le mot de passe du premier administrateur, créé au premier démarrage.
   La cinquième, `OPENAI_API_KEY`, se laisse **vide** : aucune fonctionnalité
   actuelle ne s'en sert, l'auto-configuration correspondante étant désactivée
   dans `application.yml`.
4. **Apply**. Le premier build prend ~5 min (compilation Maven dans l'image),
   et le premier démarrage est plus lent que les suivants.

L'adresse obtenue ressemble à `https://smartfleet-api.onrender.com`.

Le blueprint active le profil `postgres` (`SPRING_PROFILES_ACTIVE=postgres`) ;
c'est `smartfleet/src/main/resources/application-postgres.yml` qui assemble la
chaîne JDBC à partir des `POSTGRES_*`. Ce détour n'est pas cosmétique : Neon
comme Render publient l'adresse de leur base au format
`postgresql://utilisateur:mot-de-passe@hôte/base`, que le pilote JDBC refuse —
un service configuré avec cette chaîne telle quelle ne démarre pas.

Ces variables sont aussi la façon de déménager la base ailleurs (Supabase, une
machine à soi, une formule payante) : on change les valeurs, pas le code.

**Vérifier avant de continuer :**

```bash
curl https://smartfleet-api.onrender.com/actuator/health
# {"status":"UP"}

curl -X POST https://smartfleet-api.onrender.com/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"<ADMIN_EMAIL>","password":"<ADMIN_PASSWORD>"}'
# 200 + un token
```

Le second appel confirme que la base est branchée **et** que l'administrateur
existe. Il peut ensuite créer les autres comptes depuis l'écran Utilisateurs,
et les chefs de projet les opérateurs depuis l'écran Opérateurs.

### Ce que fait le premier démarrage

Flyway crée le schéma (migrations de `db/migration/postgresql`) et Hibernate
vérifie qu'il correspond aux entités. Ensuite :

- **en service** (`SEED_ENABLED=false`, réglage de `render.yaml`) : s'il
  n'existe aucun administrateur actif, celui de `ADMIN_EMAIL` et
  `ADMIN_PASSWORD` est créé. Une base qui en a déjà un ignore ces deux
  valeurs : les laisser en place ne recrée ni ne modifie rien ;
- **en démonstration** (`SEED_ENABLED=true`, réglage par défaut du compose et
  du poste de développement) : `DataSeeder` insère le jeu de départ,
  **uniquement si la table des utilisateurs est vide**. L'écran de connexion
  propose alors ces comptes en raccourci :

| Compte | Mot de passe | Rôle |
|---|---|---|
| `admin@smartfleet.com` | `admin123` | ADMIN (administrateur) |
| `gestion@smartfleet.com` | `gestion123` | GESTIONNAIRE (chef de projet) |
| `dg@smartfleet.com` | `direction123` | DG (direction générale, lecture seule) |
| `conducteur@smartfleet.com` | `conduct123` | CONDUCTEUR (opérateur) |
| `jean@smartfleet.com` | `jean123` | CONDUCTEUR |
| `awa@smartfleet.com` | `awa123` | CONDUCTEUR |
| `bamba@smartfleet.com` | `bamba123` | CONDUCTEUR |
| `fatou@smartfleet.com` | `fatou123` | CONDUCTEUR |

Plus 8 engins (6 internes, 2 en location) et 5 fiches conducteur aux
habilitations distinctes.

> Ces identifiants sont publics. Ils conviennent à une démonstration, pas à une
> mise en service.

### Une base créée avec le jeu de départ (la base en ligne)

La base en ligne a été créée avec `SEED_ENABLED=true` : elle contient très
probablement ces comptes, avec ces mots de passe. Couper le jeu de départ ne
les retire pas. Après la mise à jour :

1. Le journal de Render nomme, au démarrage, les comptes actifs qui ont encore
   leur mot de passe public (« Comptes encore ouverts avec le mot de passe
   public du jeu d'essai : … »).
2. Se connecter en administrateur, puis **Paramètres → Mon mot de passe**.
3. **Utilisateurs** : les comptes concernés portent la mention « Mot de passe
   public », et un bandeau les liste. Pour chacun, **Mot de passe** (en fixer
   un nouveau, à communiquer à la personne) ou **Désactiver**.
4. Le bandeau disparaît quand plus aucun compte actif n'est exposé ; le
   journal de Render n'en parle plus au démarrage suivant.

### Comptes et sessions

- **Inscription libre fermée** par défaut : les comptes sont créés par
  l'administrateur (Utilisateurs) et les opérateurs par le chef de projet
  (Opérateurs). `REGISTRATION_ENABLED=true` la rouvre ; l'écran de connexion
  suit ce réglage.
- **Un compte qui part** se désactive (Utilisateurs → Désactiver) : il ne peut
  plus se connecter, ses sessions se ferment sur-le-champ, son historique
  reste. La suppression n'est possible que pour un compte sans historique.
- **Mot de passe oublié** : l'administrateur en fixe un nouveau
  (Utilisateurs → Mot de passe) ; la personne le change ensuite depuis son
  profil. Aucun courriel n'est envoyé.
- **Sessions** : gardées en base (seule l'empreinte du jeton est stockée),
  valables 12 heures (`SESSION_HOURS`), elles survivent aux redémarrages et à
  la mise en veille de Render. Elles se ferment à la déconnexion, à la
  désactivation du compte et à un changement de mot de passe.
- **Essais en série** : après 5 mots de passe erronés en 15 minutes sur une
  même adresse, la connexion à cette adresse est suspendue 15 minutes.

---

## 3. Interface — Vercel

1. Vercel → **Add New** → **Project** → importer le même dépôt.
2. Laisser le framework sur *Other* : `vercel.json` porte déjà la commande de
   construction et le dossier de sortie.
3. **Environment Variables** — une seule, et elle est indispensable :

   | Nom | Valeur |
   |---|---|
   | `VITE_API_URL` | `https://smartfleet-api.onrender.com` |

   Sans adresse, l'interface appelle `/api` sur son propre domaine et chaque
   écran reste vide. Cette variable est lue à la construction : **la modifier
   impose un redéploiement**, un simple redémarrage ne la reprend pas.

4. **Deploy**.

`vercel.json` envoie sur chaque page les mêmes en-têtes de sécurité que le
nginx de la pile Docker (`frontend/nginx-security-headers.conf`) : politique de
sécurité du contenu, interdiction d'afficher l'application dans un cadre,
types de fichiers stricts. Une différence : l'API étant sur une autre adresse,
la politique autorise les appels vers toute adresse HTTPS (`connect-src 'self'
https:`). Une fois l'adresse de l'API fixée, la restreindre à celle-ci
(`connect-src 'self' https://smartfleet-api.onrender.com`). Un test de
l'interface (`deployHeaders.test.ts`) vérifie que les deux fichiers restent
alignés.

---

## 4. Refermer le périmètre CORS

Le blueprint autorise `https://*.vercel.app`, ce qui couvre les déploiements de
prévisualisation pendant la mise au point. Une fois le domaine définitif connu,
le restreindre dans Render → `smartfleet-api` → Environment :

```
CORS_ORIGINS=https://smartfleet.vercel.app
```

Plusieurs origines se séparent par une virgule.

---

## 5. Recette après déploiement

Le parcours qui prouve que la chaîne tient — chaque étape échoue visiblement si
le maillon précédent est cassé. Les adresses sont celles du jeu de départ ; en
service, utiliser des comptes créés par l'administrateur :

1. Connexion `gestion@smartfleet.com` → la flotte affiche 8 engins.
2. Créer une mission : le sélecteur de conducteur montre les habilitations
   (« Pelle, Tractopelle »), pas `undefined`.
3. Connexion `awa@smartfleet.com` → la mission apparaît dans « Mes missions ».
4. Départ, plein de carburant, retour → les compteurs remontent côté gestion.
5. Validation par le gestionnaire → mission clôturée, engin de nouveau disponible.
6. Connexion `admin@smartfleet.com` → le tableau de bord reflète les mêmes
   chiffres, sans zone grisée.

---

## 6. Variante : un serveur avec Docker

Tout tient sur une machine : la base PostgreSQL, l'API et l'interface, servie
par nginx qui relaie `/api` vers l'API. Aucun compte chez un hébergeur, aucune
mise en veille. Il faut une machine avec Docker (Docker Desktop sous Windows ou
macOS, Docker Engine sous Linux), 2 Go de mémoire libre et un accès à Internet
pour la première construction.

### Installer

```bash
git clone https://github.com/JuniorMinkoSon/SMART-FLLET.git
cd SMART-FLLET
cp .env.example .env
# Dans .env, renseigner POSTGRES_PASSWORD (mot de passe long). Sans lui, le
# compose refuse de démarrer. Pour une mise en service plutôt qu'une
# démonstration : SEED_ENABLED=false, ADMIN_EMAIL et ADMIN_PASSWORD.
docker compose up -d --build
```

La première construction télécharge les dépendances de Maven et de npm dans
les images : une dizaine de minutes sur une connexion lente (mesuré en recette).
Les suivantes réutilisent ce qui n'a pas changé : 1 à 2 minutes. Un
téléchargement coupé en route est retenté automatiquement, trois fois.

L'application répond sur `http://<serveur>:8081` (port réglable par
`FRONTEND_PORT`). L'API n'est publiée que sur la machine elle-même
(`http://127.0.0.1:9090/actuator/health`), et la base ne l'est pas du tout.

### Vérifier

```bash
docker compose ps
# quatre services « healthy » : db, backend, frontend, backup
```

Puis le parcours de la partie 5, à l'adresse du serveur.

### Rapports par mail et suivi GPS

Deux options, réglées dans `.env` (voir `.env.example`) :

- **Rapports par mail** : `MAIL_HOST`, `MAIL_USERNAME`, `MAIL_PASSWORD`. Avec Gmail,
  créer une adresse dédiée et un « mot de passe d'application ».
- **GPS** : choisir un `GPS_TOKEN` long et au hasard, puis démarrer avec
  `docker compose --profile gps up -d`. Ouvrir aux boîtiers le port 5055 (téléphones)
  et celui de `GPS_DEVICE_PORT` ; le modèle de boîtier donne son port sur
  traccar.org/devices. Qui connaît l'identifiant d'un boîtier peut envoyer de
  fausses positions à sa place : ne pas publier ces identifiants.

Le GPS demande un serveur avec Docker : Render ne reçoit que des pages web, pas les
messages des boîtiers.

### Sauvegarder et restaurer la base

Le CDC (§7) demande une sauvegarde périodique. La base vit dans le volume
Docker `smartfleet_smartfleet-db` : elle survit à `docker compose down` et aux
mises à jour, mais pas à `docker compose down -v` ni à la perte du disque.

Le service `backup` du compose s'en charge : une sauvegarde par jour dans le
dossier `sauvegardes/`, à côté du compose, gardée 14 jours (`BACKUP_KEEP_DAYS`).
La première est faite au démarrage. Un échec est retenté l'heure suivante, et
`docker compose ps` affiche `backup` « unhealthy » si la dernière sauvegarde a
plus de 26 heures.

> Copier ce dossier sur une autre machine (cron, `rsync`, disque externe) :
> une sauvegarde restée sur le serveur disparaît avec lui. Elle contient toutes
> les données de l'entreprise, ne pas la rendre accessible.

Sauvegarde immédiate, avant une mise à jour par exemple :

```bash
docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc -f /tmp/sauvegarde.dump'
docker compose cp db:/tmp/sauvegarde.dump ./smartfleet-AAAA-MM-JJ.dump
```

Restauration, qui remplace le contenu de la base par celui du fichier :

```bash
docker compose stop backend
docker compose cp ./sauvegardes/smartfleet-AAAA-MM-JJ.dump db:/tmp/restauration.dump
docker compose exec -T db sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists --no-owner /tmp/restauration.dump'
docker compose start backend
```

Le fichier est écrit dans le conteneur puis copié : une redirection
(`pg_dump ... > fichier`) abîme la sauvegarde sous Windows PowerShell, qui
réencode ce qu'il reçoit.

**La base en ligne (Neon) n'est pas couverte par ce service.** La sauvegarder
par `pg_dump` avec l'adresse de connexion Neon, ou par une branche dans la console Neon.

### Mettre à jour

```bash
git pull
docker compose up -d --build
```

Les données restent dans le volume. Au démarrage, Flyway applique les
migrations nouvelles, s'il y en a (voir « Points connus »).

### HTTPS

Le compose sert l'application en HTTP. Exposé sur Internet, il doit passer
derrière un proxy qui ajoute le chiffrement (CDC §7 : connexions chiffrées) :
Caddy, Traefik, ou le nginx de l'hébergeur, avec un certificat Let's Encrypt.
Sur un réseau d'entreprise fermé, le HTTP seul reste une décision à prendre
avec le client.

---

## Points connus

**Render s'endort après 15 min sans trafic.** La requête suivante prend ~50 s,
le temps que le conteneur redémarre. Une première connexion qui semble bloquée
n'est donc pas une panne — mais devant un jury, une minute d'écran figé se
remarque. Deux parades : ouvrir l'application quelques minutes avant de la
montrer, ou faire appeler `/actuator/health` toutes les 10 min par un service de
ping gratuit (cron-job.org, UptimeRobot). Les 750 heures-instance mensuelles de
la formule gratuite couvrent un service éveillé en permanence, à condition qu'il
soit le seul du compte.

**Neon met son calcul en veille après 5 min d'inactivité.** Le réveil est de
l'ordre de la seconde et reste invisible derrière celui de Render. Le pool de
connexions en tient compte : `max-lifetime` est réglé sous ce seuil pour ne pas
conserver de connexions que la base a déjà fermées de son côté.

**Aucune formule ici n'expire, mais la place n'est pas infinie.** Neon offre
0,5 Go. Les fichiers joints aux documents des engins (5 Mo au plus chacun) sont
gardés dans la base : c'est eux qui la rempliront. Surveiller la place dans la
console Neon, et préférer des scans légers. Les conditions d'un hébergeur gratuit peuvent
évoluer — c'est la raison d'être des variables `POSTGRES_*` : changer de
fournisseur ne demande que quatre valeurs, pas une modification du code.

**Le schéma est versionné par Flyway.** Avec le profil `postgres` (Render,
Docker), Flyway applique au démarrage les migrations de
`smartfleet/src/main/resources/db/migration/postgresql`, puis Hibernate vérifie
que les entités correspondent à la base (`ddl-auto: validate`). S'il manque une
colonne, l'API refuse de démarrer, au lieu de modifier la base en silence.
L'historique des migrations jouées est dans la table `flyway_schema_history`.

- **Première mise à jour d'une base existante.** Une base créée avant Flyway
  (la base en ligne, créée par `main` ; une pile Docker du module 7) n'a pas
  d'historique. Flyway l'inscrit en version 0, puis lui applique `V1`, écrite
  pour l'amener au schéma actuel sans perdre de données : table des dépenses,
  colonnes d'engin, valeurs permises (rôle DG, événements du journal) ; puis
  `V2` : table des sessions, nouveaux événements du journal ; `V3` : missions
  annulées ; `V4` : date et compteur des pleins ; `V5` : documents des engins ;
  `V6` : incidents, entretiens programmés, relevés de location, et réunion des
  marques, prestataires, chantiers et clients écrits de plusieurs façons. Le journal de
  Render doit montrer `Successfully baselined schema with version: 0`, puis
  `Successfully applied 6 migrations to schema "public", now at version v6`.
  Sur une base neuve, seul ce second message apparaît, précédé de
  « All configured schemas are empty… » : c'est normal.
- **Avant de fusionner dans `main`** une version qui ajoute une migration,
  sauvegarder la base en ligne : `pg_dump` avec l'adresse de connexion Neon, ou
  une branche de sauvegarde dans la console Neon. Une migration en échec est
  annulée (PostgreSQL l'exécute dans une transaction) et l'API ne démarre pas ;
  Render garde alors la version précédente en ligne.
- **Modifier une entité** (colonne, table, valeur d'énumération) demande une
  nouvelle migration `V7__description.sql`, `V8__…`. Une migration déjà jouée
  ne se modifie jamais : Flyway compare leur somme de contrôle et refuse de
  démarrer. Pour une valeur ajoutée à une énumération, la migration réécrit sa
  contrainte (`drop constraint` puis `add constraint … check (… in (…))`, sur
  le modèle de `V1`).
- **Contrôle automatique** : `PostgresSchemaMigrationTest` joue les migrations
  sur un PostgreSQL jetable (Docker requis, sinon le test est ignoré) et compare
  le résultat au schéma que décrivent les entités. Un oubli de migration le fait
  échouer, y compris pour une simple valeur d'énumération.
- La base H2 de développement reste construite par Hibernate
  (`JPA_DDL_AUTO=update`), sans Flyway.

**Le jeton d'authentification est un identifiant opaque**, pas un jeton signé :
il n'est valide que si sa session existe en base et n'a pas expiré (voir
« Comptes et sessions »). Le compteur d'essais de connexion est tenu en
mémoire : il repart de zéro au redémarrage de l'API.
