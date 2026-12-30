# Guide d'utilisation — SmartFleet

Ce guide s'adresse aux utilisateurs, profil par profil. L'installation et
l'exploitation du serveur sont décrites dans [DEPLOIEMENT.md](DEPLOIEMENT.md).

| Vous êtes… | Lisez |
|---|---|
| Opérateur (chauffeur, conducteur d'engin) | [Opérateur](#opérateur) |
| Chef de projet | [Chef de projet](#chef-de-projet) |
| Direction générale | [Direction générale](#direction-générale) |
| Administrateur | [Administrateur](#administrateur), puis Chef de projet |

## Se connecter

1. Ouvrez l'adresse de l'application dans un navigateur (téléphone ou
   ordinateur).
2. Entrez l'email et le mot de passe reçus de votre responsable.
3. À la première connexion, changez ce mot de passe : **Profil → Mon mot de
   passe** sur téléphone, **Paramètres → Mon mot de passe** sur ordinateur.

La session dure 12 heures. Après 5 mots de passe erronés, la connexion est
suspendue 15 minutes. Mot de passe oublié : demandez-en un nouveau à votre chef
de projet ou à l'administrateur.

---

## Opérateur

L'application s'utilise au téléphone, avec le menu du bas : **Accueil, Mission,
Frais, Engin, Historique, Profil**. Sans réseau, voir
[Travailler sans réseau](#travailler-sans-réseau).

### Partir en mission

1. **Accueil** affiche votre mission. Touchez **DÉMARRER**.
2. Relevez le **compteur (km)** et les **heures moteur**, réglez le niveau de
   **carburant**.
3. Faites le tour de l'engin et répondez pour chaque point : pneus, freins,
   éclairage, carrosserie. **OK** ou **Défaut**. En cas de défaut, décrivez ce
   que vous avez constaté.
4. Confirmez.

Des **freins en défaut** bloquent le départ : prévenez votre chef de projet. Un
autre défaut est signalé, sans empêcher de partir.

### Saisir un plein ou une dépense

Dans **Frais**, tant que votre mission est ouverte :

- **Saisir un plein** : litres, montant, station, date, et le compteur si
  possible ;
- **Saisir une dépense** : péage, lavage, réparation… avec le numéro du reçu.

Gardez le reçu. En cas d'erreur, seul votre chef de projet peut supprimer une
saisie.

### Travailler sans réseau

Sur le chantier, l'application s'ouvre même sans connexion, à condition de
l'avoir ouverte une fois avec du réseau sur ce téléphone. Pour l'avoir comme une
application, choisissez **Ajouter à l'écran d'accueil** dans le navigateur.

- Départ, retour, pleins, dépenses et incidents se saisissent normalement.
- Un bandeau **En attente du réseau** montre ce qui n'est pas encore parti. L'envoi
  se fait tout seul dès que le réseau revient et que l'application est ouverte.
- Si une saisie est refusée, le motif s'affiche : corrigez, réessayez ou supprimez.
- L'heure retenue pour un départ ou un retour est celle de l'envoi.
- Incident grave : appelez, n'attendez pas le réseau.

### Signaler un incident

Panne, accident ou vol pendant la mission : **Accueil → SIGNALER UN INCIDENT**.
Décrivez ce qui s'est passé et cochez la case si l'engin ne peut plus travailler.
Votre chef de projet reçoit une alerte. La suite donnée s'affiche au même endroit.

### Rentrer de mission

1. **Accueil → ENREGISTRER LE RETOUR**.
2. Relevez compteurs et carburant, puis refaites les quatre contrôles.
3. L'écran affiche les écarts depuis le départ. Votre chef de projet contrôle
   ensuite l'engin et clôture la mission.

---

## Chef de projet

### Créer une mission

1. **Missions** ou **Planning → Créer une mission**. Dans le planning, cliquer un
   jour libre remplit déjà l'engin et la date.
2. Indiquez la période, l'engin, l'opérateur, le chantier, et si besoin le
   client et le budget.
3. Vérifiez le récapitulatif et validez.

Seuls les engins libres et les opérateurs libres **et habilités** pour ce type
d'engin peuvent être choisis. Un engin ne peut pas être réservé deux fois sur la
même période.

### Modifier ou annuler avant le départ

Ouvrez la mission :

- **Changer engin / opérateur** remplace l'un, l'autre, ou les deux ;
- **Annuler la mission** demande un motif, libère l'engin et l'opérateur, et
  garde la mission dans l'historique.

Une fois le départ enregistré, ces deux boutons disparaissent : la mission se
termine par un retour.

### Valider un retour

Dans **Départs & retours**, chaque retour présente les relevés et les défauts
signalés :

- **Valider le retour** clôture la mission et libère l'engin ;
- **Rapport de clôture** (fiche de la mission, dès le retour) : relevés, écarts,
  état de l'engin et coût réel, à imprimer ou à enregistrer en PDF.
- **Envoyer en maintenance** clôture la mission et ouvre une intervention à
  l'atelier.

### Gérer la flotte et l'atelier

- **Flotte → Ajouter un engin** : engin de l'entreprise (interne) ou en location
  (externe, avec prestataire, contrat, tarif et dates). La fiche d'un engin
  réunit ses missions, ses pleins, ses dépenses et son coût cumulé.
- Un engin vendu ou rendu se **retire du parc** depuis sa fiche : son historique
  reste.
- **Documents** (onglet de la fiche d'un engin) : carte grise, assurance, visite
  technique ou autre, avec le fichier scanné (PDF, JPEG ou PNG, 5 Mo maximum).
  Une alerte prévient 30 jours avant l'échéance. Pour un renouvellement, ajoutez
  le nouveau document sans supprimer l'ancien : il passe en « Remplacé » et
  n'alerte plus.
- **Atelier** : planifiez une intervention, puis clôturez-la avec son coût réel
  et l'état de l'engin.

- **Incidents** (dans l'Atelier) : envoyez l'engin à l'atelier, ou réglez
  l'incident sans réparation. Envoyé à l'atelier, il se règle tout seul à la
  clôture de l'intervention.
- **Entretiens programmés** (dans l'Atelier) : une vidange tous les 10 000 km ou
  toutes les 250 heures, par exemple. L'intervention s'ouvre seule au retour de
  mission qui atteint l'échéance. L'engin reste utilisable jusqu'à son entrée à
  l'atelier.

### Éviter les doublons

- **Marque, prestataire, chantier, client** : choisissez dans la liste proposée.
  Une variante (« cat », « CATERPILLAR ») reprend l'orthographe déjà connue.
- **Plein, dépense ou réparation déjà saisis** : un message le signale. S'il
  s'agit bien d'une autre opération, cliquez sur **Enregistrer quand même**.

### Gérer les opérateurs

**Opérateurs → Ajouter un conducteur** crée la fiche et le compte de connexion.
Cochez les types d'engins qu'il peut conduire : sans habilitation, il ne peut pas
être affecté. Le mot de passe s'affiche **une seule fois** : notez-le et
transmettez-le.

### Suivre les coûts

- **Carburant** : pleins et consommation réelle de chaque engin, en L/100 km ou
  en L/h. Elle se calcule sur les missions terminées qui ont au moins un plein.
- **Dépenses** : toutes les autres dépenses, par engin, type et période.
- **Locations** : ce qui est dû pour chaque engin externe, selon ses jours ou ses
  heures d'usage. **Enregistrer** crée la dépense : ne la ressaisissez pas. Pour
  corriger, supprimez cette dépense puis enregistrez de nouveau.
- La fiche d'une mission compare le coût réel au budget.
- **Rapports** : coûts par engin, par chantier et par période, à exporter en CSV
  (Excel) ou à imprimer en PDF.

### Suivre les engins par GPS

**Suivi GPS** montre les engins sur une carte, avec leur trajet du jour choisi,
la distance, le temps de déplacement et le temps d'arrêt.

1. Posez un boîtier GPS sur l'engin. Pour un essai, un téléphone suffit : installez
   **Traccar Client** et indiquez l'adresse du serveur, port 5055.
2. Dès qu'il émet, le boîtier apparaît en haut de l'écran.
3. **Ajouter un boîtier** : choisissez l'engin et l'identifiant du boîtier.
4. **Boîtier et zone** : fixez une zone autour de la position actuelle. Une alerte
   urgente prévient si l'engin en sort.

Les trajets sont effacés après 90 jours. Prévenez les opérateurs que leur engin
est suivi.

### Recevoir les rapports par mail

En bas de **Rapports**, choisissez le rythme (chaque lundi ou chaque 1er du mois) et
les destinataires. Le mail donne les coûts de la période passée et joint un
fichier Excel. **Envoyer maintenant** permet de vérifier.

### Traiter les alertes

La cloche en haut de l'écran donne le nombre d'alertes. Elles disparaissent
d'elles-mêmes une fois la cause réglée.

| Alerte | Que faire |
|---|---|
| Retour en retard | Joindre l'opérateur. Urgent si l'engin est attendu sur une autre mission |
| Départ jamais enregistré | Faire enregistrer le départ, ou annuler la mission |
| Retour à valider | Départs & retours |
| Mission sans engin disponible | Changer l'engin, ou annuler la mission |
| Carburant faible (30 % ou moins) | Prévoir un plein |
| Engin en maintenance, hors service ou en mauvais état | Atelier |
| Fin de location (15 jours avant) | Prolonger le contrat ou rendre l'engin |
| Document à renouveler (30 jours avant) ou expiré | Renouveler, puis ajouter le nouveau document sur la fiche de l'engin |
| Incident à traiter | Atelier, section Incidents |
| Entretien bientôt dû ou à faire | Atelier : faire entrer l'engin, puis clôturer |
| Engin hors de sa zone | Joindre l'opérateur, ou modifier la zone dans Suivi GPS |
| Permis bientôt expiré (30 jours avant) | Demander le renouvellement |

---

## Direction générale

Ce profil consulte sans rien modifier : tableau de bord, alertes, rapports,
missions, planning, flotte et documents des engins, carburant et dépenses. **Rapports** donne les coûts
par engin, par chantier et par période, avec export CSV et impression.

---

## Administrateur

L'administrateur dispose de tous les écrans du chef de projet, et en plus
d'**Utilisateurs** :

- **Nouveau compte** : nom, email, rôle et mot de passe provisoire (8 caractères
  au moins). Les opérateurs se créent plutôt depuis **Opérateurs**, qui ajoute
  leur fiche et leurs habilitations ;
- **Mot de passe** : en fixer un nouveau pour une personne qui l'a oublié ;
- **Désactiver** : la personne ne peut plus se connecter et ses sessions se
  ferment aussitôt ; son historique reste. À préférer à la suppression.

Un compte marqué **« Mot de passe public »** utilise encore un mot de passe de
démonstration : changez-le ou désactivez le compte avant d'ouvrir l'application.
