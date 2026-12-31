/** The places being compared with the main one, kept on this device. */
import { isPlace, placeKey, type Place } from './place'

/** Including the main place. */
export const MOST_PLACES = 5

const STORAGE_KEY = 'clearest-night:compared'

/** The places to compare with the main one: no repeats, and no more than fit. */
export function tidy(others: readonly Place[], main: Place): Place[] {
  const seen = new Set([placeKey(main)])
  return others
    .filter((p) => !seen.has(placeKey(p)) && seen.add(placeKey(p)))
    .slice(0, MOST_PLACES - 1)
}

export function loadCompared(isValidZone: (zone: string) => boolean): Place[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')
    return Array.isArray(saved) ? saved.filter(isPlace).filter((p) => isValidZone(p.zone)) : []
  } catch {
    return []
  }
}

export function saveCompared(places: readonly Place[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(places))
  } catch {
    // Private browsing or full storage: they last until the page is closed.
  }
}
