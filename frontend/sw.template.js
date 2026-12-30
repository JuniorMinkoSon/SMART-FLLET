/*
 * Ouvre l'application sans réseau. Le script est complété à la construction
 * (vite.config.ts) par la liste des fichiers de l'espace opérateur.
 *
 * Les données n'y passent jamais : /api va toujours au serveur, et les saisies
 * faites hors connexion sont gardées par l'application (offlineStore).
 */
const FILES = __FILES__
const CACHE = 'smartfleet-__VERSION__'

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('smartfleet-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return
  if (request.mode === 'navigate') {
    // Réseau d'abord : une mise en ligne se voit au premier chargement.
    event.respondWith(fetch(request).catch(() => caches.match('/')))
    return
  }
  event.respondWith(caches.match(request).then((hit) => hit ?? fetch(request)))
})
