export interface Place {
  name: string
  /** County, country, or an explanation for unnamed places. */
  region: string
  latitude: number
  longitude: number
  zone: string
}

export const EXAMPLE_PLACE: Place = {
  name: 'Keswick',
  region: 'Lake District, United Kingdom',
  latitude: 54.6,
  longitude: -3.13,
  zone: 'Europe/London',
}

/**
 * Two decimals is about one kilometre: plenty for astronomy and weather, and
 * it means an exact address is never stored or sent.
 */
export const roundCoordinate = (degrees: number): number => Math.round(degrees * 100) / 100

const STORAGE_KEY = 'clearest-night:place'

export function isPlace(value: unknown): value is Place {
  if (typeof value !== 'object' || value === null) return false
  const p = value as Record<string, unknown>
  return (
    typeof p.name === 'string' && typeof p.region === 'string' && typeof p.zone === 'string' &&
    typeof p.latitude === 'number' && Math.abs(p.latitude) <= 90 &&
    typeof p.longitude === 'number' && Math.abs(p.longitude) <= 180
  )
}

export function loadPlace(isValidZone: (zone: string) => boolean): Place | null {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')
    return isPlace(saved) && isValidZone(saved.zone) ? saved : null
  } catch {
    return null
  }
}

export function savePlace(place: Place): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(place))
  } catch {
    // Private browsing or full storage: the app still works, it just forgets.
  }
}

/** Identifies a spot, to about a kilometre. */
export const placeKey = ({ latitude, longitude }: Place): string =>
  `${roundCoordinate(latitude).toFixed(2)},${roundCoordinate(longitude).toFixed(2)}`
