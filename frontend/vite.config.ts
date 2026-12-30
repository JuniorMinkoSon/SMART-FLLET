import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import type { Plugin } from 'vite'

// Cible du backend Spring Boot en développement.
const BACKEND = process.env.VITE_BACKEND_ORIGIN || 'http://localhost:9090'

/**
 * Écrit /sw.js avec les fichiers à garder pour ouvrir l'espace opérateur sans
 * réseau. Les écrans du bureau n'y sont pas : inutile de les faire télécharger
 * sur un forfait mobile.
 */
function offlineWorker(): Plugin {
  return {
    name: 'smartfleet-offline',
    apply: 'build',
    enforce: 'post',
    generateBundle(_, bundle) {
      const files = new Set<string>(['/', '/logo-smartfleet.png', '/manifest.json'])
      const add = (name: string) => {
        const chunk = bundle[name]
        if (files.has(`/${name}`) || chunk?.type !== 'chunk') return
        files.add(`/${name}`)
        chunk.viteMetadata?.importedCss.forEach((css) => files.add(`/${css}`))
        chunk.imports.forEach(add)
      }
      for (const [name, chunk] of Object.entries(bundle)) {
        if (chunk.type === 'chunk' && (chunk.isEntry || chunk.facadeModuleId?.includes('/pages/conducteur/'))) add(name)
      }
      const list = JSON.stringify([...files].sort())
      const index = bundle['index.html']
      const version = createHash('sha256')
        .update(list + (index?.type === 'asset' ? String(index.source) : ''))
        .digest('hex')
        .slice(0, 12)
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: readFileSync(path.resolve(__dirname, 'sw.template.js'), 'utf8')
          .replace('__FILES__', () => list)
          .replace('__VERSION__', version),
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), offlineWorker()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    host: '0.0.0.0',
    port: 5173,
    proxy: {
      // `/api/...` est relayé tel quel : le backend expose déjà ses routes
      // sous `/api` (ex. /api/auth/login). Pas de réécriture, pas de CORS.
      '/api': {
        target: BACKEND,
        changeOrigin: true,
      },
    },
  },
})
