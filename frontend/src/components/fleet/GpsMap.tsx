import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { GPS_STATES, gpsState } from '@/utils/gps'
import type { GpsDay, GpsTracker } from '@/utils/gps'

/** Vue de départ quand aucun engin n'a de position : la Côte d'Ivoire. */
const HOME: L.LatLngTuple = [7.5, -5.5]

/** Carte OpenStreetMap : engins, zones et trajet du jour choisi. */
export function GpsMap({ trackers, selectedId, day, onSelect }: {
  trackers: GpsTracker[]
  selectedId: string | null
  day: GpsDay | null
  onSelect: (vehicleId: string) => void
}) {
  const box = useRef<HTMLDivElement>(null)
  const map = useRef<L.Map | null>(null)
  const layer = useRef<L.LayerGroup | null>(null)
  /** Cadrage déjà fait pour cette sélection : le rafraîchissement ne doit pas bouger la carte. */
  const framed = useRef<string | null>(null)

  useEffect(() => {
    if (!box.current) return
    const m = L.map(box.current).setView(HOME, 6)
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(m)
    layer.current = L.layerGroup().addTo(m)
    map.current = m
    return () => {
      m.remove()
      map.current = null
      framed.current = null
    }
  }, [])

  useEffect(() => {
    const m = map.current
    const g = layer.current
    if (!m || !g) return
    g.clearLayers()
    const all: L.LatLngTuple[] = []
    let focus: L.LatLngTuple[] = []

    for (const t of trackers) {
      const selected = t.vehicleId === selectedId
      if (selected && t.zoneRadius && t.zoneLatitude != null && t.zoneLongitude != null) {
        L.circle([t.zoneLatitude, t.zoneLongitude], { radius: t.zoneRadius, color: '#c2410c', weight: 2, fillOpacity: 0.08 }).addTo(g)
      }
      if (t.latitude == null || t.longitude == null) continue
      const at: L.LatLngTuple = [t.latitude, t.longitude]
      all.push(at)
      if (selected) focus = [at]
      L.circleMarker(at, {
        radius: selected ? 11 : 8,
        color: '#fff',
        weight: 2,
        fillColor: GPS_STATES[gpsState(t, Date.now())].color,
        fillOpacity: 1,
      })
        // Un élément de texte, pas du HTML : le code de l'engin est saisi librement.
        .bindTooltip(Object.assign(document.createElement('span'), { textContent: t.vehicleCode }), {
          permanent: true, direction: 'top', offset: [0, -8],
        })
        .on('click', () => onSelect(t.vehicleId))
        .addTo(g)
    }

    if (day && day.points.length > 1) {
      const path = day.points.map((p): L.LatLngTuple => [p.latitude, p.longitude])
      L.polyline(path, { color: '#1d4ed8', weight: 4, opacity: 0.7 }).addTo(g)
      focus = path
    }

    const target = selectedId ? focus : all
    const key = `${selectedId ?? 'tous'}:${day?.points[0]?.at ?? ''}`
    if (target.length > 0 && framed.current !== key) {
      framed.current = key
      m.fitBounds(L.latLngBounds(target), { padding: [50, 50], maxZoom: 15 })
    }
  }, [trackers, selectedId, day, onSelect])

  return <div ref={box} className="gps-map" role="region" aria-label="Carte des engins" />
}
