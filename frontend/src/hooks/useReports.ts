import { useCallback, useEffect, useState } from 'react'
import { useApiStore } from '@/store/apiStore'
import type { CostReport, FleetReport } from '@/types'

export interface Remote<T> {
  data: T | null
  loading: boolean
  error: string | null
  reload: () => void
}

/**
 * Lecture d'un rapport serveur. Une réponse arrivée après un changement de
 * période est ignorée : sans cela, un clic rapide afficherait les chiffres
 * de la période précédente sous le libellé de la nouvelle.
 */
export function useRemote<T>(endpoint: string | null): Remote<T> {
  const [data, setData] = useState<T | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let current = true
    if (!endpoint) {
      // Rien à demander tant que la requête n'est pas complète.
      setData(null)
      setError(null)
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)
    useApiStore
      .getState()
      .fetch<T>(endpoint)
      .then((d) => {
        if (current) setData(d)
      })
      .catch((err: unknown) => {
        if (current) setError(err instanceof Error ? err.message : 'Rapport indisponible.')
      })
      .finally(() => {
        if (current) setLoading(false)
      })
    return () => {
      current = false
    }
  }, [endpoint, attempt])

  const reload = useCallback(() => setAttempt((n) => n + 1), [])
  return { data, loading, error, reload }
}

/** Coûts d'exploitation de la période (CDC §5.6). */
export function useCostReport(from?: string, to?: string): Remote<CostReport> {
  const params = new URLSearchParams()
  if (from) params.set('from', from)
  if (to) params.set('to', to)
  const query = params.toString()
  return useRemote<CostReport>(`/reports/costs${query ? `?${query}` : ''}`)
}

/** État du parc, des missions, des opérateurs et des alertes à l'instant. */
export function useFleetReport(): Remote<FleetReport> {
  return useRemote<FleetReport>('/reports')
}
