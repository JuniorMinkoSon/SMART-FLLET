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
   qu'un dépôt ne doit jamais contenir. Coller les quatre relevées à l'étape 1.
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
  -d '{"email":"admin@smartfleet.com","password":"admin123"}'
# 200 + un token
```

Le second appel confirme que la base est branchée **et** peuplée : les comptes
de démonstration ne sont créés qu'au premier démarrage sur une base vide.

### Ce que fait le premier démarrage

Flyway crée le schéma (migrations de `db/migration/postgresql`), Hibernate
vérifie qu'il correspond aux entités, puis `DataSeeder` insère le jeu de départ
**uniquement si la table des utilisateurs est vide** :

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
> mise en service : sur un déploiement réel, changer les mots de passe après le
> premier démarrage ou vider la table des utilisateurs et créer les comptes
> depuis l'interface.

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
le maillon précédent est cassé :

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
# compose refuse de démarrer.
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
# trois services « healthy » : db, backend, frontend
```

Puis le parcours de la partie 5, à l'adresse du serveur.

### Sauvegarder et restaurer la base

Le CDC (§7) demande une sauvegarde périodique. La base vit dans le volume
Docker `smartfleet_smartfleet-db` : elle survit à `docker compose down` et aux
mises à jour, mais pas à `docker compose down -v` ni à la perte du disque.

Sauvegarde, dans un fichier à copier hors du serveur :

```bash
docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc -f /tmp/sauvegarde.dump'
docker compose cp db:/tmp/sauvegarde.dump ./smartfleet-AAAA-MM-JJ.dump
```

Restauration, qui remplace le contenu de la base par celui du fichier :

```bash
docker compose stop backend
docker compose cp ./smartfleet-AAAA-MM-JJ.dump db:/tmp/restauration.dump
docker compose exec -T db sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists --no-owner /tmp/restauration.dump'
docker compose start backend
```

Le fichier est écrit dans le conteneur puis copié : une redirection
(`pg_dump ... > fichier`) abîme la sauvegarde sous Windows PowerShell, qui
réencode ce qu'il reçoit.

Pour une sauvegarde quotidienne, planifier les deux commandes de sauvegarde
(cron sous Linux, Planificateur de tâches sous Windows ; `-T` les rend
utilisables sans terminal) et copier les fichiers sur une autre machine. Une sauvegarde restée sur le serveur disparaît avec lui.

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
0,5 Go, largement au-delà de ce que consomme cette application : il n'y a rien à
surveiller avant longtemps. Les conditions d'un hébergeur gratuit peuvent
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
  colonnes d'engin, valeurs permises (rôle DG, événements du journal). Le
  journal de Render doit montrer
  `Successfully baselined schema with version: 0`, puis
  `Successfully applied 1 migration to schema "public", now at version v1`.
  Sur une base neuve, seul ce second message apparaît, précédé de
  « All configured schemas are empty… » : c'est normal.
- **Avant de fusionner dans `main`** une version qui ajoute une migration,
  sauvegarder la base en ligne : `pg_dump` avec l'adresse de connexion Neon, ou
  une branche de sauvegarde dans la console Neon. Une migration en échec est
  annulée (PostgreSQL l'exécute dans une transaction) et l'API ne démarre pas ;
  Render garde alors la version précédente en ligne.
- **Modifier une entité** (colonne, table, valeur d'énumération) demande une
  nouvelle migration `V2__description.sql`, `V3__…`. Une migration déjà jouée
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
il est valide tant qu'il existe côté serveur et ne porte ni expiration ni
signature vérifiable.
