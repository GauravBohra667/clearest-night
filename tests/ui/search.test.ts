import { afterEach, describe, expect, it, vi } from 'vitest'
import { searchPlaces } from '../../src/places/geocoding'
import { parsePostcode, readPostcode } from '../../src/places/postcode'

const KESWICK = { id: 1, name: 'Keswick', latitude: 54.60123, longitude: -3.12987, timezone: 'Europe/London', country: 'United Kingdom', country_code: 'GB', admin1: 'England', admin2: 'Cumbria', population: 4658 }
const IOWA = { ...KESWICK, id: 2, country: 'United States', country_code: 'US', admin1: 'Iowa', admin2: 'Keokuk', population: 240, timezone: 'America/Chicago' }
const HOME = { latitude: 54.600703, longitude: -3.137152, parish: 'Keswick', admin_district: 'Cumberland', country: 'England' }

/** Answers by address, and keeps a list of what was asked. */
function serve(places: Record<string, unknown[]>, postcodes: Record<string, unknown> = {}): string[] {
  const asked: string[] = []
  vi.stubGlobal('fetch', (address: string) => {
    asked.push(address)
    const url = new URL(address)
    if (url.host === 'geocoding-api.open-meteo.com') return Promise.resolve(Response.json({ results: places[url.searchParams.get('name')!] }))
    const result = postcodes[url.pathname]
    return Promise.resolve(result ? Response.json({ result }) : new Response('{}', { status: 404 }))
  })
  return asked
}
afterEach(() => vi.unstubAllGlobals())

describe('UK postcodes', () => {
  it('reads them however they are typed', () => {
    for (const text of ['CA12 5JR', 'ca125jr', ' Ca12  5jr ', '1 Main Street, Keswick, CA12 5JR']) {
      expect(readPostcode(text), text).toEqual({ area: 'CA12', rest: '5JR' })
    }
    expect(['M1 1AE', 'm11ae', 'E20 2ST', 'e202st', 'W1A 1AA', 'SW1A1AA', 'B33 8TH'].map((t) => Object.values(readPostcode(t)!).join(' ')))
      .toEqual(['M1 1AE', 'M1 1AE', 'E20 2ST', 'E20 2ST', 'W1A 1AA', 'SW1A 1AA', 'B33 8TH'])
  })
  it('uses the first half until the rest is typed', () => {
    for (const text of ['CA12', 'ca12 5', 'CA12 5J', 'CA125J']) expect(readPostcode(text), text).toEqual({ area: 'CA12', rest: null })
  })
  it('leaves place names and other countries’ postcodes alone', () => {
    for (const text of ['Keswick', 'Ae', 'Ho', '90210', '75001', 'K1A 0B1', 'Paris 15', 'York, UK', '']) expect(readPostcode(text), text).toBeNull()
  })
  it('names the place after the first half only, with rounded coordinates', () => {
    const found = parsePostcode({ result: HOME }, { area: 'CA12', rest: '5JR' })
    expect(found).toEqual({
      id: 0, name: 'CA12', label: 'CA12 5JR', region: 'Keswick, Cumberland, England', latitude: 54.6, longitude: -3.14, zone: 'Europe/London',
    })
  })
  it('copes with lists, missing areas and missing positions', () => {
    expect(parsePostcode({ result: { ...HOME, parish: ['A', 'B'], admin_district: ['X', 'Y', 'Z'], country: ['England'] } }, { area: 'CA12', rest: null }))
      .toMatchObject({ region: 'X, Y, England' })
    expect(parsePostcode({ result: { ...HOME, parish: 'Manchester, unparished area', admin_district: 'Manchester' } }, { area: 'M1', rest: '1AE' }))
      .toMatchObject({ region: 'Manchester, England' })
    expect(parsePostcode({ result: { ...HOME, latitude: null, longitude: null } }, { area: 'JE2', rest: '4UH' })).toBeNull()
    expect(parsePostcode(null, { area: 'JE2', rest: null })).toBeNull()
  })
  it('sends a whole postcode to the postcode service only', async () => {
    const asked = serve({}, { '/postcodes/CA125JR': HOME })
    expect(await searchPlaces('1 Main Street, ca12 5jr')).toHaveLength(1)
    expect(await searchPlaces('ZZ99 9ZZ')).toEqual([])
    expect(asked).toEqual(['https://api.postcodes.io/postcodes/CA125JR', 'https://api.postcodes.io/postcodes/ZZ999ZZ'])
  })
  it('tries an unknown first half as a place name', async () => {
    serve({ A1: [{ ...KESWICK, name: 'A1' }] })
    expect((await searchPlaces('A1')).map((p) => p.name)).toEqual(['A1'])
  })
})

describe('places with their area', () => {
  it('uses the area to choose, with or without a comma', async () => {
    serve({ Keswick: [IOWA, KESWICK] })
    for (const text of ['Keswick, Cumbria', 'Keswick Cumbria', 'Keswick, UK', 'Keswick, cumb', 'Keswick, Cumbria, UK']) {
      expect((await searchPlaces(text, 'US')).map((p) => p.id), text).toEqual([1])
    }
    expect((await searchPlaces('Keswick, USA', 'GB')).map((p) => p.id)).toEqual([2])
  })
  it('shows every match when none is in the area given', async () => {
    serve({ Keswick: [IOWA, KESWICK] })
    expect((await searchPlaces('Keswick, Atlantis', 'GB')).map((p) => p.id)).toEqual([1, 2])
    expect(await searchPlaces('Keswick Atlantis', 'GB')).toEqual([])
  })
  it('puts an exact foreign postcode first', async () => {
    serve({ 2000: [{ ...IOWA, population: 689_545, postcodes: ['20001'] }, { ...KESWICK, id: 3, country_code: 'BE', population: 500, postcodes: ['2000'] }] })
    expect((await searchPlaces('2000', 'GB')).map((p) => p.id)).toEqual([3, 2])
  })
})
