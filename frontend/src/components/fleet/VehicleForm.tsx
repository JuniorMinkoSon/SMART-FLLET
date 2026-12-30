import { FormEvent, ReactNode, useState } from 'react'
import { AlertCircle } from 'lucide-react'
import { VEHICLE_TYPES } from '@/data/vehicleTypes'
import { CHARGE_BEARER_LABELS } from '@/types'
import type { ChargeBearer, RentalRateUnit, VehicleInput, VehicleOwnership } from '@/types'
import { Suggestions } from '@/components/fleet/Suggestions'
import { validateVehicleInput } from './vehicleValidation'

interface VehicleFormProps {
  mode: 'create' | 'edit'
  initial: VehicleInput
  /** Lève une erreur dont le message est affiché dans le formulaire. */
  onSubmit: (input: VehicleInput) => Promise<void>
  onCancel: () => void
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="form-section">
      <legend className="form-section-title">{title}</legend>
      {children}
    </fieldset>
  )
}

/**
 * Fiche engin, en création comme en modification (cahier des charges §5.1).
 *
 * Les compteurs d'entrée n'apparaissent qu'à la création : ensuite ils
 * n'avancent que par les relevés de départ et de retour de mission.
 */
export function VehicleForm({ mode, initial, onSubmit, onCancel }: VehicleFormProps) {
  const [form, setForm] = useState<VehicleInput>(initial)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const set = <K extends keyof VehicleInput>(key: K, value: VehicleInput[K]) =>
    setForm((f) => ({ ...f, [key]: value }))

  const external = form.ownership === 'EXTERNE'

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const invalid = validateVehicleInput(form, mode)
    if (invalid) {
      setError(invalid)
      return
    }
    setError(null)
    setSaving(true)
    try {
      await onSubmit(form)
    } catch (err) {
      // Le message du serveur nomme la cause (code déjà pris, dates, etc.) :
      // il est affiché tel quel, le formulaire reste ouvert pour corriger.
      setError(err instanceof Error ? err.message : 'Enregistrement impossible.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate>
      <Suggestions />
      <Section title="Identification">
        <div className="form-row">
          <div className="field">
            <label htmlFor="veh-code">Code engin *</label>
            <input
              id="veh-code"
              value={form.code}
              onChange={(e) => set('code', e.target.value)}
              placeholder="P-011"
              required
            />
          </div>
          <div className="field">
            <label htmlFor="veh-plate">Immatriculation *</label>
            <input
              id="veh-plate"
              value={form.plate}
              onChange={(e) => set('plate', e.target.value)}
              placeholder="CI-0000-XX"
              required
            />
          </div>
        </div>

        <div className="form-row">
          <div className="field">
            <label htmlFor="veh-type">Type *</label>
            <select id="veh-type" value={form.type} onChange={(e) => set('type', e.target.value)}>
              {/* Un type hors liste (saisi avant la liste commune) reste sélectionnable. */}
              {!VEHICLE_TYPES.includes(form.type as never) && <option>{form.type}</option>}
              {VEHICLE_TYPES.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="veh-name">Désignation</label>
            <input
              id="veh-name"
              value={form.name}
              onChange={(e) => set('name', e.target.value)}
              placeholder="Pelle hydraulique 336E"
            />
          </div>
        </div>

        <div className="form-row form-row-3">
          <div className="field">
            <label htmlFor="veh-brand">Marque</label>
            <input
              id="veh-brand"
              list="known-brands"
              value={form.brand}
              onChange={(e) => set('brand', e.target.value)}
              placeholder="Caterpillar"
            />
          </div>
          <div className="field">
            <label htmlFor="veh-model">Modèle</label>
            <input
              id="veh-model"
              value={form.model}
              onChange={(e) => set('model', e.target.value)}
              placeholder="336E"
            />
          </div>
          <div className="field">
            <label htmlFor="veh-year">Année</label>
            <input
              id="veh-year"
              type="number"
              inputMode="numeric"
              min={1950}
              max={new Date().getFullYear() + 1}
              value={form.manufactureYear}
              onChange={(e) => set('manufactureYear', e.target.value)}
            />
          </div>
        </div>

        <div className="form-row">
          <div className="field">
            <label htmlFor="veh-site">Site / chantier actuel</label>
            <input
              id="veh-site"
              list="known-sites"
              value={form.site}
              onChange={(e) => set('site', e.target.value)}
              placeholder="Chantier Bingerville"
            />
          </div>
          <div className="field">
            <label htmlFor="veh-condition">État</label>
            <select
              id="veh-condition"
              value={form.condition}
              onChange={(e) => set('condition', e.target.value as VehicleInput['condition'])}
            >
              <option value="BON">Bon</option>
              <option value="MOYEN">Moyen</option>
              <option value="MAUVAIS">Mauvais</option>
            </select>
          </div>
        </div>
      </Section>

      {mode === 'create' && (
        <Section title="Compteurs à l'entrée">
          <div className="form-row form-row-3">
            <div className="field">
              <label htmlFor="veh-km">Kilométrage</label>
              <input
                id="veh-km"
                type="number"
                inputMode="numeric"
                min={0}
                value={form.initialKm}
                onChange={(e) => set('initialKm', e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="veh-hours">Heures moteur</label>
              <input
                id="veh-hours"
                type="number"
                inputMode="numeric"
                min={0}
                value={form.initialEngineHours}
                onChange={(e) => set('initialEngineHours', e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="veh-fuel">Carburant (%)</label>
              <input
                id="veh-fuel"
                type="number"
                inputMode="numeric"
                min={0}
                max={100}
                value={form.fuelLevel}
                onChange={(e) => set('fuelLevel', e.target.value)}
              />
            </div>
          </div>
          <p className="muted small">
            Relevés une fois, à l'entrée de l'engin. Ils avancent ensuite avec les départs et
            retours de mission.
          </p>
        </Section>
      )}

      <Section title="Provenance">
        <div className="field">
          <label htmlFor="veh-ownership">L'engin appartient</label>
          {/* Un engin loué a un loyer, un entretien parfois à la charge du
              prestataire et une date de restitution : le confondre avec le
              parc propre fausse le coût de possession. */}
          <select
            id="veh-ownership"
            value={form.ownership}
            onChange={(e) => set('ownership', e.target.value as VehicleOwnership)}
          >
            <option value="INTERNE">au parc de l'entreprise (interne)</option>
            <option value="EXTERNE">à un prestataire, en location (externe)</option>
          </select>
        </div>

        {external && (
          <>
            <div className="form-row">
              <div className="field">
                <label htmlFor="veh-owner">Prestataire *</label>
                <input
                  id="veh-owner"
                  list="known-providers"
                  value={form.ownerCompany}
                  onChange={(e) => set('ownerCompany', e.target.value)}
                  placeholder="Nom du loueur"
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="veh-contract">Référence du contrat</label>
                <input
                  id="veh-contract"
                  value={form.contractReference}
                  onChange={(e) => set('contractReference', e.target.value)}
                />
              </div>
            </div>

            <div className="form-row">
              <div className="field">
                <label htmlFor="veh-start">Début de location</label>
                <input
                  id="veh-start"
                  type="date"
                  value={form.contractStartDate}
                  onChange={(e) => set('contractStartDate', e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="veh-end">Fin de location</label>
                <input
                  id="veh-end"
                  type="date"
                  value={form.contractEndDate}
                  min={form.contractStartDate || undefined}
                  onChange={(e) => set('contractEndDate', e.target.value)}
                />
              </div>
            </div>

            <div className="form-row">
              <div className="field">
                <label htmlFor="veh-rate">Tarif de location (F CFA)</label>
                <input
                  id="veh-rate"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  value={form.rentalRate}
                  onChange={(e) => set('rentalRate', e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="veh-rate-unit">Unité du tarif</label>
                <select
                  id="veh-rate-unit"
                  value={form.rentalRateUnit}
                  onChange={(e) => set('rentalRateUnit', e.target.value as RentalRateUnit)}
                >
                  <option value="JOUR">Par jour</option>
                  <option value="HEURE">Par heure moteur</option>
                </select>
              </div>
            </div>

            <div className="form-row">
              <div className="field">
                <label htmlFor="veh-fuel-payer">Carburant</label>
                <select
                  id="veh-fuel-payer"
                  value={form.fuelPaidBy}
                  onChange={(e) => set('fuelPaidBy', e.target.value as ChargeBearer | '')}
                >
                  <option value="">Non précisé</option>
                  {(Object.keys(CHARGE_BEARER_LABELS) as ChargeBearer[]).map((b) => (
                    <option key={b} value={b}>{CHARGE_BEARER_LABELS[b]}</option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="veh-maint-payer">Entretien</label>
                <select
                  id="veh-maint-payer"
                  value={form.maintenancePaidBy}
                  onChange={(e) => set('maintenancePaidBy', e.target.value as ChargeBearer | '')}
                >
                  <option value="">Non précisé</option>
                  {(Object.keys(CHARGE_BEARER_LABELS) as ChargeBearer[]).map((b) => (
                    <option key={b} value={b}>{CHARGE_BEARER_LABELS[b]}</option>
                  ))}
                </select>
              </div>
            </div>
          </>
        )}
      </Section>

      {error && (
        <div className="form-feedback is-error" role="alert">
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      <div className="form-actions">
        <button type="button" className="btn btn-secondary" onClick={onCancel} disabled={saving}>
          Annuler
        </button>
        <button type="submit" className="btn btn-primary" disabled={saving}>
          {saving ? 'Enregistrement…' : mode === 'create' ? "Ajouter l'engin" : 'Enregistrer'}
        </button>
      </div>
    </form>
  )
}
