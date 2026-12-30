import { useRemote } from './useReports'
import type { Availability } from '@/types'

/**
 * Engins et opérateurs libres sur la période, selon le serveur (même règle de
 * chevauchement que la création). Rien n'est demandé tant que la période est
 * incomplète ou inversée.
 */
export function useAvailability(start: string, end: string) {
  const ready = !!start && !!end && end >= start
  const query = new URLSearchParams({ start, end }).toString()
  return useRemote<Availability>(ready ? `/missions/availability?${query}` : null)
}
