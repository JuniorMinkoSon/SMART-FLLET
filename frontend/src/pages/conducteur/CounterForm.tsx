import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { DriverLayout } from './DriverLayout'
import { useDriverData } from './useDriverData'
import { DepartureNotice } from './DepartureNotice'
import { useMissionWorkflow } from '@/hooks/useMissionWorkflow'
import { formatNumber } from '@/utils/format'
import {
  emptyAnswers, expectedResult, faultsOf, toChecklist, validateReading,
} from '@/utils/checklist'
import type { ChecklistAnswers } from '@/utils/checklist'
import { ChecklistField } from '@/components/fleet/ChecklistField'
import { AlertCircle, AlertTriangle, CheckCircle2 } from 'lucide-react'
import { Pill } from '@/components/ui'
import { MISSION_STATUS_LABELS } from '@/types'
import { useFleetStore } from '@/store/fleetStore'

export function CounterForm({ mode }: { mode: 'depart' | 'retour' }) {
  const { mission: current } = useDriverData()
  const missions = useFleetStore((s) => s.missions)
  const vehicles = useFleetStore((s) => s.vehicles)
  // La mission est fixée à l'ouverture du formulaire. Une fois le retour
  // enregistré, la mission courante devient la suivante : sans cela, l'écran
  // de fin aurait montré cette autre mission au lieu du retour saisi.
  const [missionId, setMissionId] = useState(current?.id)
  useEffect(() => {
    if (!missionId && current) setMissionId(current.id)
  }, [current, missionId])
  const mission = missions.find((m) => m.id === (missionId ?? current?.id))
  const vehicle = vehicles.find((v) => v.id === mission?.vehicleId)
  const { startMission, returnMission } = useMissionWorkflow()
  const navigate = useNavigate()
  const [error, setError] = useState('')

  const [km, setKm] = useState(vehicle ? String(vehicle.km) : '')
  const [hours, setHours] = useState(vehicle ? String(vehicle.engineHours) : '')
  const [fuel, setFuel] = useState(vehicle ? vehicle.fuelLevel : 50)
  const [answers, setAnswers] = useState<ChecklistAnswers>(emptyAnswers)
  const [anomaly, setAnomaly] = useState('')
  const [showAnomaly, setShowAnomaly] = useState(false)
  const [saved, setSaved] = useState(false)
  const [busy, setBusy] = useState(false)

  // Ouvert directement (lien, rechargement), le formulaire s'affiche avant
  // l'arrivée des données : les compteurs restaient vides. On reprend ceux de
  // l'engin dès qu'ils arrivent, une seule fois, sans écraser une saisie.
  const prefilled = useRef(!!vehicle)
  useEffect(() => {
    if (!vehicle || prefilled.current) return
    prefilled.current = true
    setKm(String(vehicle.km))
    setHours(String(vehicle.engineHours))
    setFuel(vehicle.fuelLevel)
  }, [vehicle])

  if (!mission || !vehicle) {
    return (
      <DriverLayout title={mode === 'depart' ? 'Départ de mission' : 'Retour de mission'}>
        <div className="card">
          <p className="muted">Aucune mission en cours.</p>
        </div>
      </DriverLayout>
    )
  }

  // Le départ ne vaut que pour une mission affectée, le retour que pour une
  // mission en cours : sinon le formulaire se remplissait pour être refusé
  // par le serveur, après la saisie de toute la checklist.
  const expected = mode === 'depart' ? 'affectee' : 'en_cours'
  if (mission.status !== expected && !saved) {
    return (
      <DriverLayout title={mode === 'depart' ? 'Départ de mission' : 'Retour de mission'}>
        <div className="card">
          <p>
            {mode === 'depart' ? 'Aucun départ à enregistrer' : 'Aucun retour à enregistrer'} : la mission{' '}
            <strong>{mission.code}</strong> est {MISSION_STATUS_LABELS[mission.status].toLowerCase()}.
          </p>
          <Link to="/conducteur" className="btn btn-secondary btn-block" style={{ marginTop: 12 }}>
            Retour à l'accueil
          </Link>
        </div>
      </DriverLayout>
    )
  }

  const dep = mission.departure
  const kmNum = Number(km)
  const hoursNum = Number(hours)

  const faults = faultsOf(answers)
  const verdict = expectedResult(answers)
  // Au départ, la référence est le dernier relevé de l'engin ; au retour,
  // celui du départ. Le serveur applique la même règle.
  const reference =
    mode === 'depart'
      ? { km: vehicle.km, engineHours: vehicle.engineHours, label: "le dernier relevé de l'engin" }
      : { km: dep?.km, engineHours: dep?.engineHours, label: 'celui du départ' }

  const submit = async () => {
    const invalid = validateReading(
      { km, engineHours: hours, fuelLevel: fuel, answers, anomaly },
      reference,
    )
    if (invalid) {
      setError(invalid)
      return
    }
    setError('')
    setBusy(true)
    try {
      const reading = {
        km: kmNum,
        engineHours: hoursNum,
        fuelLevel: fuel,
        checklist: toChecklist(answers),
        anomaly: anomaly.trim() || undefined,
      }
      if (mode === 'depart') {
        await startMission(mission.id, reading)
        navigate('/conducteur')
      } else {
        await returnMission(mission.id, reading)
        setSaved(true)
      }
    } catch (err) {
      // Le formulaire reste ouvert avec le motif du serveur : un départ
      // refusé ne doit pas ressembler à un départ enregistré.
      setError(err instanceof Error ? err.message : 'Enregistrement impossible.')
    } finally {
      setBusy(false)
    }
  }

  if (saved && dep) {
    return (
      <DriverLayout title="Retour enregistré">
        <div className="card" style={{ textAlign: 'center' }}>
          <div><CheckCircle2 size={40} color="var(--green)" /></div>
          <h2 style={{ margin: '10px 0' }}>Données enregistrées</h2>
          <div className="divider" />
          <div className="stat-row">
            <span className="muted">Écart kilométrage</span>
            <strong>{formatNumber(kmNum - dep.km)} km</strong>
          </div>
          <div className="stat-row">
            <span className="muted">Écart heures</span>
            <strong>{formatNumber(hoursNum - dep.engineHours)} h</strong>
          </div>
          <div className="stat-row">
            <span className="muted">Carburant consommé</span>
            <strong>{dep.fuelLevel - fuel} %</strong>
          </div>
          <div className="stat-row">
            <span className="muted">Statut</span>
            <Pill tone="warning">En contrôle</Pill>
          </div>
          {faults.length > 0 && (
            <p className="muted small" style={{ marginTop: 10, textAlign: 'left' }}>
              Défaut signalé ({faults.join(', ')}) : votre chef de projet en est informé.
            </p>
          )}
          <button className="btn btn-primary btn-block btn-lg" style={{ marginTop: 16 }} onClick={() => navigate('/conducteur')}>
            Terminer
          </button>
        </div>
      </DriverLayout>
    )
  }

  return (
    <DriverLayout title={mode === 'depart' ? 'Départ de mission' : 'Retour de mission'}>
      {error && (
        <div className="form-feedback is-error" role="alert" style={{ marginBottom: 16 }}>
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}
      {mode === 'depart' && <DepartureNotice mission={mission} />}
      <div className="card">
        <p className="strong" style={{ marginBottom: 14 }}>
          {mission.code} · {vehicle.code} — {vehicle.type}
        </p>
        <div className="field">
          <label htmlFor="cf-km">Compteur (km)</label>
          <input id="cf-km" type="number" min="0" value={km} onChange={(e) => setKm(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="cf-hours">Heures moteur</label>
          <input id="cf-hours" type="number" min="0" value={hours} onChange={(e) => setHours(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="cf-fuel">Carburant — {fuel} %</label>
          <div className="range-row">
            <input
              id="cf-fuel"
              type="range"
              min={0}
              max={100}
              value={fuel}
              onChange={(e) => setFuel(Number(e.target.value))}
            />
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-title">État de l'engin</div>
        <ChecklistField value={answers} onChange={setAnswers} disabled={busy} />
        {verdict === 'CRITIQUE' && (
          <div className="notice is-danger" role="status" style={{ marginTop: 12 }}>
            <AlertTriangle size={16} />
            <span>
              {mode === 'depart'
                ? "Freins en défaut : le départ sera refusé et l'engin immobilisé pour réparation."
                : "Freins en défaut : l'engin sera immobilisé dès l'enregistrement du retour."}
            </span>
          </div>
        )}
        {faults.length > 0 || showAnomaly ? (
          <div className="field" style={{ marginTop: 12 }}>
            <label htmlFor="cf-anomaly">
              {faults.length > 0 ? `Décrivez le défaut (${faults.join(', ')})` : 'Observation'}
            </label>
            <textarea
              id="cf-anomaly"
              rows={3}
              value={anomaly}
              onChange={(e) => setAnomaly(e.target.value)}
              placeholder="Ce que vous avez constaté…"
            />
          </div>
        ) : (
          <button type="button" className="link-btn" style={{ marginTop: 10 }} onClick={() => setShowAnomaly(true)}>
            + Ajouter une observation
          </button>
        )}
      </div>

      {mode === 'retour' && dep && (
        <div className="card">
          <div className="card-title">Calcul automatique</div>
          <div className="stat-row">
            <span className="muted">Kilométrage</span>
            <strong>{Number.isFinite(kmNum) ? formatNumber(Math.max(0, kmNum - dep.km)) : '—'} km</strong>
          </div>
          <div className="stat-row">
            <span className="muted">Heures</span>
            <strong>{Number.isFinite(hoursNum) ? formatNumber(Math.max(0, hoursNum - dep.engineHours)) : '—'} h</strong>
          </div>
          <div className="stat-row">
            <span className="muted">Carburant consommé</span>
            <strong>{Math.max(0, dep.fuelLevel - fuel)} %</strong>
          </div>
        </div>
      )}

      <button className="btn btn-primary btn-block btn-lg" onClick={submit} disabled={busy}>
        {busy ? 'Enregistrement…' : mode === 'depart' ? 'CONFIRMER LE DÉPART' : 'ENREGISTRER LE RETOUR'}
      </button>
    </DriverLayout>
  )
}
