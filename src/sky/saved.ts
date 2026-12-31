/** How dark the sky is at each place, as chosen by the person using the app. */
import { FAINTEST_STAR, type SkyLevel } from './limits'

const STORAGE_KEY = 'clearest-night:skies'

function read(): Record<string, SkyLevel> {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')
    return typeof saved === 'object' && saved !== null ? (saved as Record<string, SkyLevel>) : {}
  } catch {
    return {}
  }
}

export function loadSkyLevel(placeKey: string): SkyLevel | null {
  const level = read()[placeKey]
  return level && Object.hasOwn(FAINTEST_STAR, level) ? level : null
}

export function saveSkyLevel(placeKey: string, level: SkyLevel): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...read(), [placeKey]: level }))
  } catch {
    // Private browsing or full storage: it lasts until the page is closed.
  }
}
