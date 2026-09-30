import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Cible du backend en développement.
// Le port est configurable : 8080 est fréquemment déjà pris par un Apache
// local (XAMPP/WAMP), et le codage en dur obligeait alors à arrêter ce
// service pour travailler sur Volta.
const BACKEND = process.env.VITE_BACKEND_ORIGIN || 'http://localhost:8080'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      '/api': BACKEND,
    },
  },
})
