/** How dark the sky is at each place, as chosen by the person using the app. */
import { FAINTEST_STAR, type SkyLevel } from './limits'

const STORAGE_KEY = 'clearest-night:skies'

/** Choices made since the page opened, in case they can't be saved. */
const recent = new Map<string, SkyLevel>()
const listeners = new Set<() => void>()

/** Calls back after any change. Returns a way to stop. */
export function onSkyLevelChange(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function read(): Record<string, SkyLevel> {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')
    return typeof saved === 'object' && saved !== null ? (saved as Record<string, SkyLevel>) : {}
  } catch {
    return {}
  }
}

export function loadSkyLevel(placeKey: string): SkyLevel | null {
  const level = recent.get(placeKey) ?? read()[placeKey]
  return level && Object.hasOwn(FAINTEST_STAR, level) ? level : null
}

export function saveSkyLevel(placeKey: string, level: SkyLevel): void {
  recent.set(placeKey, level)
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...read(), [placeKey]: level }))
  } catch {
    // Private browsing or full storage: it lasts until the page is closed.
  }
  listeners.forEach((listener) => listener())
}
