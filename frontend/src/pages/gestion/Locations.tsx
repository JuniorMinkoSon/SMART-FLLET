import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertCircle, Truck } from 'lucide-react'
import { Blank, Cell, ErrorState, Identity, ListTable, Loader, Modal, Panel, Row } from '@/components/ui'
import { useCanManage } from '@/hooks/useCanManage'
import { api } from '@/services/apiClient'
import { useFleetStore } from '@/store/fleetStore'
import { isPossibleDuplicate } from '@/utils/duplicates'
import { todayIso } from '@/utils/expenses'
import { formatAmount, formatDate, formatNumber } from '@/utils/format'
import { previousMonth, rentalBlocker } from '@/utils/rentals'
import type { RentalLine } from '@/utils/rentals'

const messageOf = (err: unknown) => (err instanceof Error ? err.message : 'Opération impossible.')
const usage = (l: RentalLine) => `${formatNumber(l.quantity)} ${l.unit === 'HEURE' ? 'h' : l.quantity > 1 ? 'jours' : 'jour'}`

/**
 * Location des engins externes, calculée sur leur usage réel (CDC §6). Le
 * relevé validé devient une dépense « Location » : rien n'est à ressaisir.
 */
export function Locations() {
  const canAct = useCanManage()
  const refresh = useFleetStore((s) => s.refresh)
  const today = todayIso()
  const [{ from, to }, setPeriod] = useState(() => previousMonth(today))
  const [lines, setLines] = useState<RentalLine[] | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [billing, setBilling] = useState<RentalLine | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [duplicate, setDuplicate] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  const validPeriod = Boolean(from && to && from <= to)

  // `isCurrent` écarte la réponse d'une période quittée entre-temps.
  const load = useCallback(async (isCurrent: () => boolean = () => true) => {
    if (!validPeriod) return
    setLoadError(null)
    try {
      const rows = await api.get<RentalLine[]>(`/rentals?from=${from}&to=${to}`)
      if (isCurrent()) setLines(rows)
    } catch (err) {
      if (isCurrent()) setLoadError(messageOf(err))
    }
  }, [from, to, validPeriod])

  useEffect(() => {
    let current = true
    setLines(null)
    void load(() => current)
    return () => {
      current = false
    }
  }, [load])

  const bill = async () => {
    if (!billing) return
    setBusy(true)
    setError(null)
    try {
      await api.post('/rentals', { vehicleId: billing.vehicleId, from, to, confirmDuplicate: duplicate })
      setNotice(`Location de ${billing.vehicleCode} enregistrée en dépense : ${formatAmount(billing.amount)}.`)
      setBilling(null)
      await Promise.all([load(), refresh()])
    } catch (err) {
      setDuplicate(isPossibleDuplicate(err))
      setError(messageOf(err))
    } finally {
      setBusy(false)
    }
  }

  const columns = [
    { key: 'vehicle', label: 'Engin' },
    { key: 'provider', label: 'Prestataire' },
    { key: 'rate', label: 'Tarif' },
    { key: 'usage', label: 'Usage' },
    { key: 'amount', label: 'Montant dû', numeric: true },
    { key: 'state', label: 'Situation' },
  ]

  return (
    <div className="page">
      <div className="page-head">
        <div className="page-head-text">
          <h1>Locations</h1>
          <div className="page-head-sub">Engins loués à un prestataire, facturés selon leur usage</div>
        </div>
      </div>

      {notice && (
        <div className="notice is-success" role="status" style={{ marginBottom: 'var(--sp-4)' }}>{notice}</div>
      )}

      <div className="form-row">
        <div className="field">
          <label htmlFor="rent-from">Du</label>
          <input id="rent-from" type="date" value={from} onChange={(e) => setPeriod({ from: e.target.value, to })} />
        </div>
        <div className="field">
          <label htmlFor="rent-to">Au</label>
          <input id="rent-to" type="date" value={to} onChange={(e) => setPeriod({ from, to: e.target.value })} />
        </div>
      </div>

      {!validPeriod ? (
        <div className="form-feedback is-error" role="alert">
          <AlertCircle size={18} />
          <span>Indiquez une date de début, puis une date de fin qui la suit.</span>
        </div>
      ) : loadError ? (
        <ErrorState message={loadError} onRetry={() => load()} />
      ) : !lines ? (
        <Loader label="Calcul des locations…" />
      ) : (
        <Panel flush>
          {lines.length === 0 ? (
            <Blank
              Icon={Truck}
              title="Aucun engin loué"
              text="Un engin externe se déclare sur sa fiche, avec son prestataire et son tarif."
            />
          ) : (
            <ListTable columns={columns}>
              {lines.map((l) => {
                const blocker = rentalBlocker(l, to, today)
                return (
                  <Row key={l.vehicleId}>
                    <Cell label="Engin"><Identity title={l.vehicleCode} meta={l.vehicleType} /></Cell>
                    <Cell label="Prestataire">
                      <Identity title={l.provider ?? '—'} meta={l.contractReference ?? undefined} />
                    </Cell>
                    <Cell label="Tarif">
                      {l.rate == null ? (
                        <Link to={`/flotte/${l.vehicleId}`}>À renseigner</Link>
                      ) : (
                        `${formatAmount(l.rate)} / ${l.unit === 'HEURE' ? 'heure' : 'jour'}`
                      )}
                    </Cell>
                    <Cell label="Usage">{usage(l)}</Cell>
                    <Cell label="Montant dû" numeric primary>{l.rate == null ? '—' : formatAmount(l.amount)}</Cell>
                    <Cell label="Situation">
                      {blocker || !canAct ? (
                        <span className="muted">
                          {blocker ?? 'À enregistrer'}
                          {l.alreadyBilled && ` : ${formatAmount(l.billed)}`}
                        </span>
                      ) : (
                        <button
                          className="btn btn-primary btn-sm"
                          onClick={() => {
                            setError(null)
                            setDuplicate(false)
                            setNotice(null)
                            setBilling(l)
                          }}
                        >
                          Enregistrer
                        </button>
                      )}
                    </Cell>
                  </Row>
                )
              })}
            </ListTable>
          )}
        </Panel>
      )}

      <p className="muted small" style={{ marginTop: 'var(--sp-4)' }}>
        À la journée : les jours entre le départ et le retour. À l’heure : les heures moteur des missions rentrées dans
        la période. Pour corriger un relevé, supprimez sa dépense « Location » dans{' '}
        <Link to="/depenses">Dépenses</Link>, puis enregistrez-le de nouveau.
      </p>

      <Modal
        open={billing !== null}
        title={`Enregistrer la location de ${billing?.vehicleCode ?? ''} ?`}
        onClose={() => setBilling(null)}
        footer={
          <>
            <button className="btn btn-secondary" onClick={() => setBilling(null)} disabled={busy}>Annuler</button>
            <button className="btn btn-primary" onClick={bill} disabled={busy}>
              {busy ? 'Enregistrement…' : duplicate ? 'Enregistrer quand même' : 'Enregistrer la dépense'}
            </button>
          </>
        }
      >
        {billing && (
          <p>
            {billing.provider}, du {formatDate(from)} au {formatDate(to)} : {usage(billing)}, soit{' '}
            <strong>{formatAmount(billing.amount)}</strong>.
          </p>
        )}
        {error && (
          <div className="form-feedback is-error" role="alert">
            <AlertCircle size={18} />
            <span>{error}</span>
          </div>
        )}
      </Modal>
    </div>
  )
}
