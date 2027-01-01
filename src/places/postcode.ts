/** UK postcode search with postcodes.io. Sends only the postcode. */
import type { FoundPlace } from './geocoding'
import { roundCoordinate } from './place'

const ENDPOINT = 'https://api.postcodes.io'
const AREA = '[A-Z]{1,2}\\d[A-Z\\d]?'

export interface Postcode {
  /** The first half, such as CA12. */
  area: string
  /** The second half, such as 5JR, once it's all there. */
  rest: string | null
}

/**
 * The UK postcode in some text: whole, at the end of an address, or its first
 * half on its own. One that's still being typed counts as its first half.
 */
export function readPostcode(text: string): Postcode | null {
  const tidy = text.trim().toUpperCase()
  const whole = new RegExp(`(?:^|[\\s,])(${AREA})\\s*(\\d[A-Z]{2})$`).exec(tidy)
  if (whole) return { area: whole[1]!, rest: whole[2]! }
  const part = new RegExp(`^(${AREA})$`).exec(tidy) ?? new RegExp(`^(${AREA})\\s*\\d[A-Z]?$`).exec(tidy)
  return part && { area: part[1]!, rest: null }
}

const words = (value: unknown): string[] =>
  (Array.isArray(value) ? value : [value]).filter((v): v is string => typeof v === 'string')

/**
 * The place for an answer from postcodes.io, or null if it has no position, as
 * in Jersey and Guernsey. The list shows the whole postcode, but the place is
 * named after its first half, so a home's postcode is never saved or shared.
 */
export function parsePostcode(body: unknown, { area, rest }: Postcode): FoundPlace | null {
  const result = (body as { result?: unknown } | null)?.result as Record<string, unknown> | null | undefined
  if (typeof result?.latitude !== 'number' || typeof result.longitude !== 'number') return null
  const parish = rest ? words(result.parish).filter((p) => !p.includes('unparished')) : []
  const district = words(result.admin_district).slice(0, 2).join(', ')
  return {
    id: 0,
    name: area,
    region: [...new Set([...parish, district, words(result.country)[0]])].filter(Boolean).join(', '),
    latitude: roundCoordinate(result.latitude),
    longitude: roundCoordinate(result.longitude),
    zone: 'Europe/London',
    ...(rest && { label: `${area} ${rest}` }),
  }
}

export async function findPostcode(postcode: Postcode, signal?: AbortSignal): Promise<FoundPlace | null> {
  const { area, rest } = postcode
  const url = rest ? `${ENDPOINT}/postcodes/${area}${rest}` : `${ENDPOINT}/outcodes/${area}`
  const response = await fetch(url, signal ? { signal } : {})
  if (response.status === 404) return null
  if (!response.ok) throw new Error(`Postcode search failed (${response.status})`)
  return parsePostcode(await response.json(), postcode)
}
