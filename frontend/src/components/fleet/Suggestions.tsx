import { useFleetStore } from '@/store/fleetStore'
import { knownValues } from '@/utils/duplicates'

/**
 * Marques, prestataires, chantiers et clients déjà connus, proposés pendant la
 * saisie par l'attribut `list` des champs : choisir évite d'écrire autrement.
 */
export function Suggestions() {
  const { vehicles, missions } = useFleetStore()
  const lists: Record<string, string[]> = {
    'known-brands': knownValues(...vehicles.map((v) => v.brand)),
    'known-providers': knownValues(...vehicles.map((v) => v.ownerCompany)),
    'known-sites': knownValues(...vehicles.map((v) => v.site), ...missions.map((m) => m.site)),
    'known-clients': knownValues(...missions.map((m) => m.client)),
  }
  return (
    <>
      {Object.entries(lists).map(([id, values]) => (
        <datalist id={id} key={id}>
          {values.map((v) => <option key={v} value={v} />)}
        </datalist>
      ))}
    </>
  )
}
