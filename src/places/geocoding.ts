/** Place search with Open-Meteo, which uses GeoNames data. Sends only the typed text. */
import { roundCoordinate, type Place } from './place'

const ENDPOINT = 'https://geocoding-api.open-meteo.com/v1/search'

export interface FoundPlace extends Place {
  id: number
}

interface RawResult {
  id: number
  name: string
  latitude: number
  longitude: number
  timezone: string
  country?: string
  country_code?: string
  admin1?: string
  admin2?: string
  population?: number
}

const isRawResult = (value: unknown): value is RawResult => {
  if (typeof value !== 'object' || value === null) return false
  const r = value as Record<string, unknown>
  return (
    typeof r.id === 'number' && typeof r.name === 'string' && typeof r.timezone === 'string' &&
    typeof r.latitude === 'number' && typeof r.longitude === 'number'
  )
}

/** How much bigger a foreign town must be to outrank one in the reader's country. */
const HOME_BOOST = 20

/**
 * Turn a response into places, most likely first: exact names, then larger
 * places, with a boost for the reader's own country. A UK reader searching
 * "Keswick" gets Cumbria rather than Iowa, but "Sydney" is still Australia.
 */
export function parseResults(body: unknown, homeCountry?: string, query = ''): FoundPlace[] {
  const results = (body as { results?: unknown } | null)?.results
  if (!Array.isArray(results)) return []
  const wanted = query.trim().toLowerCase()
  const isExact = (r: RawResult) => Number(r.name.toLowerCase() === wanted)
  const weight = (r: RawResult) =>
    ((r.population ?? 0) + 1) * (homeCountry !== undefined && r.country_code === homeCountry ? HOME_BOOST : 1)
  return results
    .filter(isRawResult)
    .sort((a, b) => isExact(b) - isExact(a) || weight(b) - weight(a))
    .map((r) => ({
      id: r.id,
      name: r.name,
      region: [...new Set([r.admin2, r.admin1, r.country])].filter((x) => x && x !== r.name).join(', '),
      latitude: roundCoordinate(r.latitude),
      longitude: roundCoordinate(r.longitude),
      zone: r.timezone,
    }))
}

export async function searchPlaces(query: string, homeCountry?: string, signal?: AbortSignal): Promise<FoundPlace[]> {
  const url = `${ENDPOINT}?${new URLSearchParams({ name: query, count: '20', language: 'en' })}`
  const response = await fetch(url, signal ? { signal } : {})
  if (!response.ok) throw new Error(`Place search failed (${response.status})`)
  return parseResults(await response.json(), homeCountry, query).slice(0, 7)
}
