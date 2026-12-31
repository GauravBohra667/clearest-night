/**
 * Downloads the published values the engine is tested against and saves them
 * in tests/fixtures. Only needed to add dates: the results are committed.
 *
 *  - Positions: NASA JPL Horizons, https://ssd.jpl.nasa.gov/horizons/
 *  - Rise, set and twilight: US Naval Observatory, https://aa.usno.navy.mil/data/api
 */
import { writeFile } from 'node:fs/promises'

const PLACES = {
  Keswick: { latitude: 54.6, longitude: -3.13 },
  Quito: { latitude: -0.18, longitude: -78.47 },
  Sydney: { latitude: -33.87, longitude: 151.21 },
}
const BODIES = { Sun: 10, Moon: 301, Mercury: 199, Venus: 299, Mars: 499, Jupiter: 599, Saturn: 699, Uranus: 799, Neptune: 899 }
const TIMES = [
  '2026-01-15 22:00', '2026-03-29 01:00', '2026-06-21 00:00', '2026-08-12 23:00', '2026-10-25 01:00',
  '2026-12-31 21:00', '2027-03-28 01:00', '2027-06-21 12:00', '2027-10-31 01:00', '2028-02-29 06:00',
  '2029-07-04 18:00', '2030-11-11 03:00',
]

async function get(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(20_000) })
  if (!response.ok) throw new Error(`${response.status} from ${url}`)
  return response
}

async function horizons(body, id, place) {
  const params = {
    format: 'text', COMMAND: `'${id}'`, OBJ_DATA: 'NO', MAKE_EPHEM: 'YES', EPHEM_TYPE: 'OBSERVER',
    // Quantities: 2 apparent RA/Dec, 4 azimuth/elevation, 9 magnitude, 10 percent lit.
    QUANTITIES: "'2,4,9,10'", ANG_FORMAT: 'DEG', APPARENT: 'AIRLESS', CSV_FORMAT: 'YES', TIME_TYPE: 'UT',
    TLIST: TIMES.map((t) => `'${t}'`).join(' '), TLIST_TYPE: 'CAL',
    ...(place
      ? { CENTER: "'coord@399'", COORD_TYPE: 'GEODETIC', SITE_COORD: `'${place.longitude},${place.latitude},0'` }
      : { CENTER: "'500@399'" }),
  }
  const text = await (await get(`https://ssd.jpl.nasa.gov/api/horizons.api?${new URLSearchParams(params)}`)).text()
  const table = text.split('$$SOE')[1]?.split('$$EOE')[0]
  if (!table) throw new Error(`No table for ${body}: ${text.slice(0, 600)}`)
  const number = (x) => (Number.isFinite(parseFloat(x)) ? parseFloat(x) : null)
  return table.trim().split('\n').map((line, i) => {
    const c = line.split(',').map((x) => x.trim())
    return {
      body, time: `${TIMES[i].replace(' ', 'T')}:00Z`,
      ra: number(c[3]), dec: number(c[4]), azimuth: number(c[5]), altitude: number(c[6]),
      magnitude: number(c[7]), illuminated: number(c[9]),
    }
  })
}

async function fetchHorizons() {
  const geocentric = []
  const topocentric = {}
  // Horizons asks for one request at a time.
  for (const [body, id] of Object.entries(BODIES)) geocentric.push(...(await horizons(body, id)))
  for (const [name, place] of Object.entries(PLACES)) {
    topocentric[name] = { ...place, rows: [] }
    for (const body of ['Sun', 'Moon', 'Jupiter']) {
      topocentric[name].rows.push(...(await horizons(body, BODIES[body], place)))
    }
  }
  await writeFile('tests/fixtures/horizons.json', JSON.stringify({ source: 'NASA JPL Horizons, apparent airless positions', geocentric, topocentric }, null, 1) + '\n')
  return geocentric.length
}

async function fetchUsno() {
  const rows = []
  for (const [place, { latitude, longitude }] of Object.entries(PLACES)) {
    for (const date of ['2026-03-20', '2026-06-21', '2026-09-22', '2026-12-31', '2027-02-14']) {
      const data = await (await get(`https://aa.usno.navy.mil/api/rstt/oneday?date=${date}&coords=${latitude},${longitude}&tz=0`)).json()
      const { sundata, moondata, fracillum } = data.properties.data
      rows.push({ place, latitude, longitude, date, sundata, moondata, fracillum })
    }
  }
  await writeFile('tests/fixtures/usno.json', JSON.stringify({ source: 'US Naval Observatory, times in UT', rows }, null, 1) + '\n')
  return rows.length
}

const results = await Promise.allSettled([fetchHorizons(), fetchUsno()])
console.log(results)
if (results.some((r) => r.status === 'rejected')) process.exitCode = 1
