export function formatFCFA(amount: number): string {
  if (amount >= 1000000) return `${(amount / 1000000).toFixed(1).replace('.0', '')}M FCFA`
  if (amount >= 1000) return `${Math.round(amount / 1000)}k FCFA`
  return `${amount} FCFA`
}

/**
 * Montant exact : « 3 500 FCFA ». formatFCFA arrondit au millier (« 4k FCFA »),
 * ce qui convient à une tuile de synthèse, pas à une ligne de dépense, à un
 * total ni à une comparaison avec un budget.
 */
export function formatAmount(amount: number): string {
  return `${Math.round(amount).toLocaleString('fr-FR')} FCFA`
}

export function formatNumber(n: number): string {
  return n.toLocaleString('fr-FR')
}

// ---------------------------------------------------------------------------
// Dates
// ---------------------------------------------------------------------------

/**
 * Le serveur envoie des dates techniques : « 2026-09-05T00:00:00 ».
 *
 * Affichées telles quelles, elles obligent le lecteur à décoder un format de
 * machine — le « T », les secondes à zéro, l'ordre année-mois-jour. Sur un
 * écran de chantier consulté vite, c'est du temps perdu à chaque coup d'œil.
 * Le formatage est fait ici, en un seul endroit, pour que tous les écrans
 * disent la même chose de la même façon.
 */

/**
 * Découpe une date ISO sans passer par le fuseau horaire.
 *
 * `new Date('2026-09-05')` est interprété en temps universel : à l'ouest de
 * Greenwich, la date affichée recule d'un jour. Les dates de mission sont des
 * jours de calendrier, pas des instants — elles se lisent donc telles
 * qu'écrites.
 */
function parts(value?: string | null): { y: number; m: number; d: number; hh: number; mm: number } | null {
  if (!value) return null
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(value.trim())
  if (!match) return null
  const [, y, m, d, hh, mm] = match
  const parsed = { y: +y, m: +m, d: +d, hh: hh ? +hh : 0, mm: mm ? +mm : 0 }
  if (parsed.m < 1 || parsed.m > 12 || parsed.d < 1 || parsed.d > 31) return null
  return parsed
}

const MONTHS = [
  'janvier', 'février', 'mars', 'avril', 'mai', 'juin',
  'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre',
]

const MONTHS_SHORT = [
  'janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin',
  'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.',
]

/** « 5 sept. 2026 ». Le tiret cadratin marque une date absente sans mentir. */
export function formatDate(value?: string | null): string {
  const p = parts(value)
  if (!p) return '—'
  return `${p.d} ${MONTHS_SHORT[p.m - 1]} ${p.y}`
}

/** « 5 septembre 2026 », pour les titres où la place ne manque pas. */
export function formatDateLong(value?: string | null): string {
  const p = parts(value)
  if (!p) return '—'
  return `${p.d === 1 ? '1er' : p.d} ${MONTHS[p.m - 1]} ${p.y}`
}

/**
 * « 5 sept. 2026 à 14:30 ».
 *
 * L'heure est omise si elle vaut minuit pile : c'est la marque d'une date
 * saisie au jour, et afficher « à 00:00 » laisserait croire à un horaire.
 */
export function formatDateTime(value?: string | null): string {
  const p = parts(value)
  if (!p) return '—'
  const day = `${p.d} ${MONTHS_SHORT[p.m - 1]} ${p.y}`
  if (p.hh === 0 && p.mm === 0) return day
  return `${day} à ${String(p.hh).padStart(2, '0')}:${String(p.mm).padStart(2, '0')}`
}

/**
 * Période lisible, resserrée sur ce qui distingue les deux bornes.
 *
 *   même jour      « le 5 sept. 2026 »
 *   même mois      « du 5 au 27 septembre 2026 »
 *   même année     « du 5 sept. au 3 oct. 2026 »
 *   années         « du 28 déc. 2026 au 3 janv. 2027 »
 *
 * Répéter le mois et l'année aux deux bornes allongeait la ligne sans rien
 * apprendre : ce qui compte, c'est ce qui change.
 */
export function formatPeriod(start?: string | null, end?: string | null): string {
  const a = parts(start)
  const b = parts(end)
  if (!a && !b) return '—'
  if (!a) return `jusqu'au ${formatDate(end)}`
  if (!b) return `à partir du ${formatDate(start)}`

  const first = a.d === 1 ? '1er' : a.d
  const last = b.d === 1 ? '1er' : b.d

  if (a.y === b.y && a.m === b.m && a.d === b.d) return `le ${formatDate(start)}`
  if (a.y === b.y && a.m === b.m) return `du ${first} au ${last} ${MONTHS[b.m - 1]} ${b.y}`
  if (a.y === b.y) {
    return `du ${first} ${MONTHS_SHORT[a.m - 1]} au ${last} ${MONTHS_SHORT[b.m - 1]} ${b.y}`
  }
  return `du ${formatDate(start)} au ${formatDate(end)}`
}

/**
 * Durée d'une période en jours, bornes comprises.
 *
 * Une mission du 5 au 5 dure un jour, pas zéro : c'est la journée travaillée
 * qu'on compte, pas l'écart entre deux points.
 */
export function periodDays(start?: string | null, end?: string | null): number | null {
  const a = parts(start)
  const b = parts(end)
  if (!a || !b) return null
  const from = Date.UTC(a.y, a.m - 1, a.d)
  const to = Date.UTC(b.y, b.m - 1, b.d)
  if (to < from) return null
  return Math.round((to - from) / 86400000) + 1
}

/** « 23 jours », « 1 jour ». Chaîne vide si la période est incomplète. */
export function formatPeriodDuration(start?: string | null, end?: string | null): string {
  const n = periodDays(start, end)
  if (n == null) return ''
  return n === 1 ? '1 jour' : `${n} jours`
}
