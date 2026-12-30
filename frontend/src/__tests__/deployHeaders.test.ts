import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

/**
 * L'interface est servie de deux façons : par nginx (pile Docker) et par
 * Vercel. Les en-têtes de sécurité sont écrits deux fois ; ce test les garde
 * identiques, à une exception près : sur Vercel, l'API est sur une autre
 * adresse (Render), d'où `connect-src 'self' https:`.
 */
describe('En-têtes de sécurité', () => {
  const nginx = readFileSync(resolve(__dirname, '../../nginx-security-headers.conf'), 'utf8')
  const nginxHeaders = Object.fromEntries(
    [...nginx.matchAll(/^add_header ([A-Za-z-]+) "([^"]+)" always;/gm)].map((m) => [m[1], m[2]]),
  )

  const vercel = JSON.parse(readFileSync(resolve(__dirname, '../../../vercel.json'), 'utf8')) as {
    headers: { source: string; headers: { key: string; value: string }[] }[]
  }
  const everyPage = vercel.headers.find((h) => h.source === '/(.*)')
  const vercelHeaders = Object.fromEntries((everyPage?.headers ?? []).map((h) => [h.key, h.value]))

  it('Vercel envoie les mêmes en-têtes que nginx sur toutes les pages', () => {
    expect(Object.keys(nginxHeaders)).toContain('Content-Security-Policy')
    expect(Object.keys(vercelHeaders).sort()).toEqual(Object.keys(nginxHeaders).sort())
    for (const [name, value] of Object.entries(nginxHeaders)) {
      const expected =
        name === 'Content-Security-Policy'
          ? value.replace("connect-src 'self'", "connect-src 'self' https:")
          : value
      expect(vercelHeaders[name], name).toBe(expected)
    }
  })

  it('la politique interdit les scripts injectés et l’affichage dans un cadre', () => {
    const csp = vercelHeaders['Content-Security-Policy']
    expect(csp).toMatch(/script-src 'self' 'sha256-[^']+';/)
    expect(csp).not.toContain('unsafe-eval')
    expect(csp).toContain("frame-ancestors 'none'")
    expect(csp).toContain("object-src 'none'")
  })
})
