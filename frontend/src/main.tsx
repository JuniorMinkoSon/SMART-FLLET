import React from 'react'
import ReactDOM from 'react-dom/client'
import { App } from './App'
import { setSessionExpiredHandler } from '@/services/apiClient'
import { useApiStore } from '@/store/apiStore'
import '@/styles/tokens.css'
import '@/styles/global.css'
import '@/styles/system.css'

// Le second client d'API (services/apiClient) prévient ici quand le serveur
// refuse la session ; il n'avait aucun destinataire et l'utilisateur restait
// sur un écran en erreur.
setSessionExpiredHandler(() => useApiStore.getState().expire())

// Après une mise en ligne, un onglet resté ouvert demande des écrans dont les
// fichiers n'existent plus. On recharge la page pour prendre la nouvelle
// version, une fois par minute au plus pour ne pas boucler si le réseau manque.
window.addEventListener('vite:preloadError', (event) => {
  const last = Number(sessionStorage.getItem('smartfleet_reload') ?? 0)
  if (Date.now() - last < 60_000) return
  sessionStorage.setItem('smartfleet_reload', String(Date.now()))
  event.preventDefault()
  window.location.reload()
})

// Garde l'application sur le téléphone pour l'ouvrir sans réseau.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch(() => undefined)
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
