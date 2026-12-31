/** Values published by NASA JPL Horizons and the US Naval Observatory. */
import { describe, expect, it } from 'vitest'
import horizons from '../fixtures/horizons.json'
import usno from '../fixtures/usno.json'
import {
  HOUR, MINUTE, PLANETS, SUN_LIMITS, findCrossings, moonEdgeAltitude, moonHorizontal, moonPhase, moonPosition,
  planetHorizontal, planetPosition, separation, sunAltitude, sunHorizontal, sunPosition, type PlanetName,
} from './engine'
import { Errors } from './helpers'

const position = (body: string, ms: number) =>
  body === 'Sun' ? sunPosition(ms) : body === 'Moon' ? moonPosition(ms) : planetPosition(body as PlanetName, ms)

const LIMIT: Record<string, number> = { Sun: 0.02, Moon: 0.1 }

describe('NASA JPL Horizons', () => {
  it.each(['Sun', 'Moon', ...PLANETS])('%s position against the stars', (body) => {
    const errors = new Errors()
    for (const row of horizons.geocentric.filter((r) => r.body === body)) {
      const ours = position(body, Date.parse(row.time))
      errors.add(separation(ours.ra, ours.dec, row.ra, row.dec), row.time)
    }
    errors.report(`${body} position vs JPL`, 'deg')
    expect(errors.count).toBe(12)
    expect(errors.max).toBeLessThan(LIMIT[body] ?? 0.25)
  })

  it.each(Object.entries(horizons.topocentric))('height and direction from %s', (name, site) => {
    const errors = new Errors()
    for (const row of site.rows) {
      const ms = Date.parse(row.time)
      const ours =
        row.body === 'Sun' ? sunHorizontal(ms, site)
        : row.body === 'Moon' ? moonHorizontal(ms, site)
        : planetHorizontal(row.body as PlanetName, ms, site)
      errors.add(separation(ours.azimuth, ours.altitude, row.azimuth!, row.altitude!), `${row.body} ${row.time}`)
    }
    errors.report(`Height and direction from ${name} vs JPL`, 'deg')
    expect(errors.count).toBe(36)
    expect(errors.max).toBeLessThan(0.25)
  })

  it('share of the Moon that is lit', () => {
    const errors = new Errors()
    for (const row of horizons.geocentric.filter((r) => r.body === 'Moon')) {
      errors.add(moonPhase(Date.parse(row.time)).illuminated * 100 - row.illuminated!, row.time)
    }
    errors.report('Moon lit vs JPL', '% points')
    expect(errors.max).toBeLessThan(0.5)
  })

  it('planet brightness', () => {
    const errors = new Errors()
    for (const row of horizons.geocentric.filter((r) => PLANETS.includes(r.body as PlanetName))) {
      if (row.magnitude === null) continue
      const ours = planetPosition(row.body as PlanetName, Date.parse(row.time))
      // Planets this close to the Sun can't be seen, and the formulas don't cover them.
      if (ours.elongation < 10) continue
      errors.add(ours.magnitude - row.magnitude, `${row.body} ${row.time}`)
    }
    errors.report('Planet brightness vs JPL', 'magnitudes')
    expect(errors.max).toBeLessThan(0.5)
  })
})

describe('US Naval Observatory rise, set and twilight times', () => {
  const PHENOMENA = {
    sundata: { Rise: ['up', SUN_LIMITS.sunset], Set: ['down', SUN_LIMITS.sunset], 'Begin Civil Twilight': ['up', -6], 'End Civil Twilight': ['down', -6] },
    moondata: { Rise: ['up', 0], Set: ['down', 0] },
  } as const

  it.each(['sundata', 'moondata'] as const)('%s', (kind) => {
    const errors = new Errors()
    for (const row of usno.rows) {
      const start = Date.parse(`${row.date}T00:00:00Z`)
      for (const { phen, time } of row[kind]) {
        const entry = (PHENOMENA[kind] as Record<string, readonly [string, number]>)[phen]
        if (!entry) continue
        const [direction, limit] = entry
        const f = (ms: number) => (kind === 'sundata' ? sunAltitude(ms, row) - limit : moonEdgeAltitude(ms, row))
        const published = Date.parse(`${row.date}T${time}:00Z`)
        const ours = findCrossings(f, start - HOUR, start + 25 * HOUR)
          .filter((c) => c.direction === direction)
          .map((c) => (c.ms - published) / MINUTE)
          .sort((a, b) => Math.abs(a) - Math.abs(b))[0]
        errors.add(ours ?? Infinity, `${row.place} ${row.date} ${phen}`)
      }
    }
    errors.report(`${kind === 'sundata' ? 'Sun' : 'Moon'} rise and set vs USNO (published to the minute)`, 'min')
    expect(errors.count).toBeGreaterThan(20)
    expect(errors.max).toBeLessThan(2)
  })
})
