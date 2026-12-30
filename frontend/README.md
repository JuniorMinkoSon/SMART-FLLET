# SmartFleet — interface

React 18, TypeScript, Vite, React Router et Zustand. L'interface lit et écrit
tout par l'API de `../smartfleet` ; elle n'a pas de données propres.

## Démarrer

```bash
npm install
npm run dev        # http://localhost:5173, /api relayé vers http://localhost:9090
```

| Variable | Effet |
|---|---|
| `VITE_BACKEND_ORIGIN` | API visée par le serveur de développement |
| `VITE_API_URL` | adresse de l'API pour une version en ligne, si elle est sur un autre domaine |

## Vérifier

```bash
npm run type-check
npm run lint
npm test
npm run build
```

## Structure de `src/`

| Dossier | Contenu |
|---|---|
| `pages/gestion/` | écrans de l'administrateur, du chef de projet et de la direction |
| `pages/conducteur/` | écrans de l'opérateur, pour téléphone |
| `components/` | mise en page, formulaires, composants communs (`ui/`) |
| `store/` | session, données de la flotte, saisies en attente du réseau |
| `services/` | appels à l'API, conversion des données, droits par rôle |
| `utils/` | règles de calcul et de contrôle, testées dans `__tests__/` |
| `styles/` | `tokens.css` porte seul les couleurs et les espacements |

`sw.template.js` devient le service worker au moment du build : il permet à
l'opérateur d'ouvrir l'application sans réseau.
