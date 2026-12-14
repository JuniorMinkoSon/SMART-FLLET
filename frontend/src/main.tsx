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

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
