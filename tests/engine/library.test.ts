/** Wide comparison with astronomy-engine, a trusted library used only in tests. */
import * as Astronomy from 'astronomy-engine'
import { describe, expect, it } from 'vitest'
import {
  DAY, MINUTE, PLANETS, SUN_LIMITS, findCrossings, moonEdgeAltitude, moonHorizontal, moonPhase, planetHorizontal,
  separation, starToHorizontal, sunAltitude, sunHorizontal, type Horizontal, type Observer,
} from './engine'
import { Errors, PLACES, angleGap } from './helpers'

const START = Date.UTC(2026, 0, 1)
/** Every 9 days and a bit for five years, so every hour and season is covered. */
const MOMENTS = Array.from({ length: 200 }, (_, i) => START + i * 9.13 * DAY)

function theirs(body: Astronomy.Body, ms: number, site: Observer): Horizontal {
  const observer = new Astronomy.Observer(site.latitude, site.longitude, 0)
  const equator = Astronomy.Equator(body, new Date(ms), observer, true, true)
  return Astronomy.Horizon(new Date(ms), observer, equator.ra, equator.dec)
}

describe('height and direction, 9 places over five years', () => {
  it.each(['Sun', 'Moon', ...PLANETS] as const)('%s', (body) => {
    const errors = new Errors()
    for (const site of PLACES) {
      for (const ms of MOMENTS) {
        const ours =
          body === 'Sun' ? sunHorizontal(ms, site)
          : body === 'Moon' ? moonHorizontal(ms, site)
          : planetHorizontal(body, ms, site)
        const other = theirs(Astronomy.Body[body], ms, site)
        errors.add(
          separation(ours.azimuth, ours.altitude, other.azimuth, other.altitude),
          `${site.name} ${new Date(ms).toISOString()}`,
        )
      }
    }
    errors.report(`${body} vs astronomy-engine`, 'deg')
    expect(errors.max).toBeLessThan(body === 'Sun' ? 0.02 : body === 'Moon' ? 0.1 : 0.25)
  })

  it('stars, from their catalogue positions', () => {
    const stars = { Sirius: [101.28716, -16.71612], Vega: [279.23473, 38.78369], Polaris: [37.95456, 89.26411], Acrux: [186.6496, -63.09909] }
    const errors = new Errors()
    for (const [name, [ra, dec]] of Object.entries(stars) as Array<[string, [number, number]]>) {
      Astronomy.DefineStar(Astronomy.Body.Star1, ra / 15, dec, 1000)
      for (const site of PLACES) {
        for (const ms of MOMENTS.slice(0, 60)) {
          const ours = starToHorizontal({ ra, dec }, site, ms)
          const other = theirs(Astronomy.Body.Star1, ms, site)
          errors.add(separation(ours.azimuth, ours.altitude, other.azimuth, other.altitude), `${name} ${site.name}`)
        }
      }
    }
    errors.report('Stars vs astronomy-engine', 'deg')
    expect(errors.max).toBeLessThan(0.02)
  })
})

it('Moon phase angle and share lit', () => {
  const angle = new Errors()
  const lit = new Errors()
  for (const ms of MOMENTS) {
    const ours = moonPhase(ms)
    const label = new Date(ms).toISOString()
    angle.add(angleGap(ours.elongation, Astronomy.MoonPhase(new Date(ms))), label)
    lit.add((ours.illuminated - Astronomy.Illumination(Astronomy.Body.Moon, new Date(ms)).phase_fraction) * 100, label)
  }
  angle.report('Moon phase angle vs astronomy-engine', 'deg')
  lit.report('Moon lit vs astronomy-engine', '% points')
  expect(angle.max).toBeLessThan(0.1)
  expect(lit.max).toBeLessThan(0.5)
})

describe('times of events', () => {
  const nearest = (times: number[], target: number) =>
    Math.min(...times.map((ms) => Math.abs(ms - target))) / MINUTE

  // The Sun and Moon skim the horizon near the poles, where a tiny change in
  // height becomes a large change in time, so those are judged separately.
  const ordinary = PLACES.filter((p) => Math.abs(p.latitude) < 60)
  const days = Array.from({ length: 45 }, (_, i) => START + i * 24.4 * DAY)

  it.each([
    ['Sunset', -1, SUN_LIMITS.sunset], ['Sunrise', 1, SUN_LIMITS.sunset],
    ['Nautical dusk', -1, -12], ['Astronomical dusk', -1, -18], ['Astronomical dawn', 1, -18],
  ] as const)('%s', (name, direction, limit) => {
    const errors = new Errors()
    let missing = 0
    for (const site of ordinary) {
      const observer = new Astronomy.Observer(site.latitude, site.longitude, 0)
      for (const ms of days) {
        const other =
          limit === SUN_LIMITS.sunset
            ? Astronomy.SearchRiseSet(Astronomy.Body.Sun, observer, direction, new Date(ms), 1)
            : Astronomy.SearchAltitude(Astronomy.Body.Sun, observer, direction, new Date(ms), 1, limit)
        const ours = findCrossings((x) => sunAltitude(x, site) - limit, ms - DAY / 24, ms + DAY + DAY / 24)
          .filter((c) => c.direction === (direction === 1 ? 'up' : 'down'))
          .map((c) => c.ms)
        // Neither finds one: it doesn't get that dark. That counts as agreement.
        if (!other) {
          if (ours.some((x) => x > ms && x < ms + DAY)) missing++
          continue
        }
        if (ours.length === 0) missing++
        else errors.add(nearest(ours, other.date.getTime()), `${site.name} ${other.date.toISOString()}`)
      }
    }
    errors.report(`${name} vs astronomy-engine`, 'min')
    expect(missing).toBe(0)
    expect(errors.max).toBeLessThan(2)
  })

  it.each([['Moonrise', 1], ['Moonset', -1]] as const)('%s', (name, direction) => {
    const errors = new Errors()
    for (const site of ordinary) {
      const observer = new Astronomy.Observer(site.latitude, site.longitude, 0)
      for (const ms of days) {
        const other = Astronomy.SearchRiseSet(Astronomy.Body.Moon, observer, direction, new Date(ms), 2)!
        const target = other.date.getTime()
        const ours = findCrossings((x) => moonEdgeAltitude(x, site), target - DAY / 8, target + DAY / 8)
          .filter((c) => c.direction === (direction === 1 ? 'up' : 'down'))
          .map((c) => c.ms)
        errors.add(nearest(ours, target), `${site.name} ${other.date.toISOString()}`)
      }
    }
    errors.report(`${name} vs astronomy-engine`, 'min')
    expect(errors.max).toBeLessThan(2)
  })

  it('Tromsø, where the Sun and Moon skim the horizon', () => {
    const site = PLACES.find((p) => p.name === 'Tromsø')!
    const observer = new Astronomy.Observer(site.latitude, site.longitude, 0)
    const errors = new Errors()
    let missed = 0
    for (let day = 0; day < 365; day += 3) {
      const ms = START + day * DAY
      for (const body of ['Sun', 'Moon'] as const) {
        const other = Astronomy.SearchRiseSet(Astronomy.Body[body], observer, 1, new Date(ms), 1)
        if (!other) continue
        const target = other.date.getTime()
        const f = (x: number) => (body === 'Sun' ? sunAltitude(x, site) - SUN_LIMITS.sunset : moonEdgeAltitude(x, site))
        const ours = findCrossings(f, target - DAY / 8, target + DAY / 8).filter((c) => c.direction === 'up').map((c) => c.ms)
        if (ours.length === 0) missed++
        else errors.add(nearest(ours, target), `${body} ${other.date.toISOString()}`)
      }
    }
    errors.report(`Tromsø rises vs astronomy-engine (${missed} grazing events not found)`, 'min')
    expect(errors.max).toBeLessThan(10)
    expect(missed).toBeLessThanOrEqual(1)
  })
})
