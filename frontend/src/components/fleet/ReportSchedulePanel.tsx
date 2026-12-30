import { FormEvent, useEffect, useState } from 'react'
import { Loader, Panel } from '@/components/ui'
import { api } from '@/services/apiClient'
import { formatDateTime } from '@/utils/format'

interface Schedule {
  enabled: boolean
  frequency: 'HEBDOMADAIRE' | 'MENSUEL'
  recipients: string[]
  lastSentAt: string | null
  lastError: string | null
  mailReady: boolean
}

const messageOf = (err: unknown) => (err instanceof Error ? err.message : 'Opération impossible.')

/** Envoi automatique du rapport par mail, avec son fichier Excel (CDC §6). */
export function ReportSchedulePanel() {
  const [saved, setSaved] = useState<Schedule | null>(null)
  const [enabled, setEnabled] = useState(false)
  const [frequency, setFrequency] = useState<Schedule['frequency']>('HEBDOMADAIRE')
  const [recipients, setRecipients] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const show = (s: Schedule) => {
    setSaved(s)
    setEnabled(s.enabled)
    setFrequency(s.frequency)
    setRecipients(s.recipients.join(', '))
  }

  useEffect(() => {
    api.get<Schedule>('/reports/schedule').then(show, (err) => setError(messageOf(err)))
  }, [])

  const run = async (action: () => Promise<Schedule>, done: string) => {
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      show(await action())
      setNotice(done)
    } catch (err) {
      setError(messageOf(err))
    } finally {
      setBusy(false)
    }
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    void run(
      () => api.put<Schedule>('/reports/schedule', { enabled, frequency, recipients: recipients.split(/[\s,;]+/).filter(Boolean) }),
      'Réglage enregistré.',
    )
  }

  return (
    <div style={{ marginTop: 'var(--sp-5)' }}>
      <Panel title="Envoi automatique par mail">
        {!saved ? (
          error ? <div className="notice is-danger" role="alert">{error}</div> : <Loader />
        ) : (
          <form onSubmit={submit} noValidate>
            {!saved.mailReady && (
              <div className="notice is-warning" role="status" style={{ marginBottom: 16 }}>
                Le serveur n’a pas encore de messagerie : rien ne partira avant son réglage.
              </div>
            )}
            <div className="form-row">
              <div className="field">
                <label htmlFor="sched-frequency">Rythme</label>
                <select
                  id="sched-frequency"
                  value={enabled ? frequency : ''}
                  onChange={(e) => {
                    setEnabled(e.target.value !== '')
                    if (e.target.value) setFrequency(e.target.value as Schedule['frequency'])
                  }}
                >
                  <option value="">Aucun envoi</option>
                  <option value="HEBDOMADAIRE">Chaque lundi, pour la semaine passée</option>
                  <option value="MENSUEL">Le 1er du mois, pour le mois passé</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="sched-recipients">Destinataires</label>
                <input id="sched-recipients" value={recipients} onChange={(e) => setRecipients(e.target.value)} placeholder="adresse1@…, adresse2@…" />
              </div>
            </div>
            <p className="muted small">
              Le mail contient les coûts de la période et un fichier Excel : synthèse, engins, chantiers, missions.
              {saved.lastSentAt && ` Dernier envoi : ${formatDateTime(saved.lastSentAt)}.`}
            </p>
            {(error ?? saved.lastError) && <div className="notice is-danger" role="alert" style={{ marginTop: 12 }}>{error ?? saved.lastError}</div>}
            {notice && <div className="notice is-success" role="status" style={{ marginTop: 12 }}>{notice}</div>}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 16 }}>
              <button type="submit" className="btn btn-primary" disabled={busy}>Enregistrer l’envoi</button>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={busy || saved.recipients.length === 0 || !saved.mailReady}
                onClick={() => void run(() => api.post<Schedule>('/reports/schedule/send'), 'Rapport envoyé.')}
              >
                Envoyer maintenant
              </button>
            </div>
          </form>
        )}
      </Panel>
    </div>
  )
}
