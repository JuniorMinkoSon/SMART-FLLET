export interface RentalLine {
  vehicleId: string
  vehicleCode: string
  vehicleType: string
  provider: string | null
  contractReference: string | null
  unit: 'JOUR' | 'HEURE' | null
  rate: number | null
  quantity: number
  amount: number
  billed: number
  alreadyBilled: boolean
}

/** Mois précédent en entier : la période qu'on facture d'ordinaire. */
export function previousMonth(today: string): { from: string; to: string } {
  const [y, m] = today.split('-').map(Number)
  const year = m === 1 ? y - 1 : y
  const month = m === 1 ? 12 : m - 1
  const pad = (n: number) => String(n).padStart(2, '0')
  const last = new Date(year, month, 0).getDate()
  return { from: `${year}-${pad(month)}-01`, to: `${year}-${pad(month)}-${pad(last)}` }
}

/** Ce qui empêche d'enregistrer la location, ou null si elle est prête. */
export function rentalBlocker(line: RentalLine, to: string, today: string): string | null {
  if (line.alreadyBilled) return 'Déjà enregistrée'
  if (line.rate == null) return 'Tarif manquant'
  if (line.quantity === 0) return 'Aucun usage'
  if (to >= today) return 'Période en cours'
  return null
}
