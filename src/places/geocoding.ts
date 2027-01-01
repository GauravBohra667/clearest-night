/** Place search with Open-Meteo, which uses GeoNames data. Sends only the typed text. */
import { roundCoordinate, type Place } from './place'
import { findPostcode, readPostcode } from './postcode'

const ENDPOINT = 'https://geocoding-api.open-meteo.com/v1/search'

export interface FoundPlace extends Place {
  id: number
  /** What to show in the list, if it isn't the name. */
  label?: string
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
  admin3?: string
  population?: number
  postcodes?: string[]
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

/** Short names people type for countries, with the codes Open-Meteo gives. */
const COUNTRY_CODES: Record<string, string> = { uk: 'gb', usa: 'us', uae: 'ae' }

const split = (text: string): string[] => text.toLowerCase().split(/[\s,]+/).filter(Boolean)

/** Whether a result is in the area given, such as "Cumbria" or "UK". The last word may be half typed. */
function isIn(r: RawResult, area: string): boolean {
  const known = split([r.admin1, r.admin2, r.admin3, r.country, r.country_code].filter(Boolean).join(' '))
  return split(area).every((word) => known.some((k) => k.startsWith(COUNTRY_CODES[word] ?? word)))
}

/**
 * Turn a response into places, most likely first: exact names, then larger
 * places, with a boost for the reader's own country. A UK reader searching
 * "Keswick" gets Cumbria rather than Iowa, but "Sydney" is still Australia.
 * With an area, only places in it count.
 */
export function parseResults(body: unknown, homeCountry?: string, query = '', area = ''): FoundPlace[] {
  const results = (body as { results?: unknown } | null)?.results
  if (!Array.isArray(results)) return []
  const wanted = query.trim().toLowerCase()
  const isExact = (r: RawResult) =>
    Number(r.name.toLowerCase() === wanted || (Array.isArray(r.postcodes) && r.postcodes.some((p) => String(p).toLowerCase() === wanted)))
  const weight = (r: RawResult) =>
    ((r.population ?? 0) + 1) * (homeCountry !== undefined && r.country_code === homeCountry ? HOME_BOOST : 1)
  return results
    .filter(isRawResult)
    .filter((r) => isIn(r, area))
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
  const ask = async (name: string): Promise<unknown> => {
    const url = `${ENDPOINT}?${new URLSearchParams({ name, count: '100', language: 'en' })}`
    const response = await fetch(url, signal ? { signal } : {})
    if (!response.ok) throw new Error(`Place search failed (${response.status})`)
    return response.json()
  }
  const postcode = readPostcode(query)
  if (postcode) {
    const found = await findPostcode(postcode, signal)
    if (found) return [found]
    // Half a postcode could be one from another country, but a whole one is only ever British.
    if (postcode.rest) return []
  }

  // Open-Meteo finds nothing for "Keswick, Cumbria", so look up the name and use the rest to choose.
  const [name = '', ...areas] = query.split(',').map((part) => part.trim())
  const body = await ask(name)
  let found = parseResults(body, homeCountry, name, areas.join(' '))
  if (found.length === 0) found = parseResults(body, homeCountry, name)
  const gap = name.lastIndexOf(' ')
  if (found.length === 0 && gap > 1) {
    const shorter = name.slice(0, gap)
    found = parseResults(await ask(shorter), homeCountry, shorter, name.slice(gap + 1))
  }
  return found.slice(0, 7)
}
