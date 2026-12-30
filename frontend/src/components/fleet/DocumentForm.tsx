import { FormEvent, useState } from 'react'
import { AlertCircle } from 'lucide-react'
import { DOCUMENT_TYPE_LABELS, expiryRequired, validateDocument } from '@/utils/documents'
import type { DocumentInput, DocumentType } from '@/utils/documents'

/** Ajout d'un document à un engin. Reste ouvert, avec le motif, si le serveur refuse. */
export function DocumentForm({
  onSubmit,
  onCancel,
}: {
  onSubmit: (input: DocumentInput) => Promise<void>
  onCancel: () => void
}) {
  const [form, setForm] = useState<DocumentInput>({
    type: '', label: '', reference: '', issuer: '', issueDate: '', expiryDate: '', file: null,
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const set = <K extends keyof DocumentInput>(key: K, value: DocumentInput[K]) => {
    setError(null)
    setForm((f) => ({ ...f, [key]: value }))
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const invalid = validateDocument(form)
    if (invalid) {
      setError(invalid)
      return
    }
    setSaving(true)
    setError(null)
    try {
      await onSubmit(form)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Enregistrement impossible.')
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate>
      <div className="field">
        <label htmlFor="doc-type">Type *</label>
        <select id="doc-type" value={form.type} onChange={(e) => set('type', e.target.value as DocumentType | '')}>
          <option value="">Choisir…</option>
          {(Object.keys(DOCUMENT_TYPE_LABELS) as DocumentType[]).map((t) => (
            <option key={t} value={t}>{DOCUMENT_TYPE_LABELS[t]}</option>
          ))}
        </select>
      </div>

      {form.type === 'AUTRE' && (
        <div className="field">
          <label htmlFor="doc-label">Intitulé *</label>
          <input
            id="doc-label"
            value={form.label}
            onChange={(e) => set('label', e.target.value)}
            placeholder="Vignette, certificat de levage…"
            maxLength={100}
          />
        </div>
      )}

      <div className="form-row">
        <div className="field">
          <label htmlFor="doc-reference">Numéro</label>
          <input id="doc-reference" value={form.reference} onChange={(e) => set('reference', e.target.value)} maxLength={100} />
        </div>
        <div className="field">
          <label htmlFor="doc-issuer">Organisme</label>
          <input
            id="doc-issuer"
            value={form.issuer}
            onChange={(e) => set('issuer', e.target.value)}
            placeholder="Assureur, centre de contrôle…"
            maxLength={100}
          />
        </div>
      </div>

      <div className="form-row">
        <div className="field">
          <label htmlFor="doc-issue">Émis le</label>
          <input id="doc-issue" type="date" value={form.issueDate} onChange={(e) => set('issueDate', e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="doc-expiry">Valable jusqu'au{expiryRequired(form.type) ? ' *' : ''}</label>
          <input id="doc-expiry" type="date" value={form.expiryDate} onChange={(e) => set('expiryDate', e.target.value)} />
        </div>
      </div>

      <div className="field">
        <label htmlFor="doc-file">Fichier (PDF, JPEG ou PNG, 5 Mo maximum)</label>
        <input
          id="doc-file"
          type="file"
          accept="application/pdf,image/jpeg,image/png"
          onChange={(e) => set('file', e.target.files?.[0] ?? null)}
        />
      </div>

      {error && (
        <div className="form-feedback is-error" role="alert">
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      <div className="form-actions">
        <button type="button" className="btn btn-secondary" onClick={onCancel} disabled={saving}>Annuler</button>
        <button type="submit" className="btn btn-primary" disabled={saving}>
          {saving ? 'Enregistrement…' : 'Enregistrer le document'}
        </button>
      </div>
    </form>
  )
}
