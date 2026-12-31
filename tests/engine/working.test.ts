import { describe, expect, it } from 'vitest'
import {
  BODIES, DAY, PLANETS, moonHorizontal, planetHorizontal, solveKepler, sunHorizontal, working, type Body, type PlanetName,
} from '../../src/engine'
import { cos, sin } from '../../src/engine/angles'
import { PLACES } from './helpers'

const START = Date.parse('2027-01-02T21:00Z')
const DATES = Array.from({ length: 24 }, (_, i) => START + i * 15.3 * DAY)

describe('the working shown in "Show the maths"', () => {
  it('ends at exactly the position the app uses', () => {
    const used = (body: Body, ms: number, where: (typeof PLACES)[number]) =>
      body === 'Sun' ? sunHorizontal(ms, where) : body === 'Moon' ? moonHorizontal(ms, where) : planetHorizontal(body as PlanetName, ms, where)
    for (const where of PLACES) for (const ms of DATES) for (const body of BODIES) {
      const w = working(body, where, ms)
      const real = used(body, ms, where)
      expect(w.altitude).toBeCloseTo(real.altitude, 9)
      expect(w.azimuth).toBeCloseTo(real.azimuth, 9)
    }
  })

  it('shows steps that really lead to the answer', () => {
    for (const where of PLACES) for (const body of BODIES) {
      const w = working(body, where, START)
      const height = sin(where.latitude) * sin(w.position.dec) + cos(where.latitude) * cos(w.position.dec) * cos(w.hourAngle)
      expect(height).toBeCloseTo(sin(w.altitude), 9)
      expect((((w.greenwich + where.longitude - w.local) % 360) + 360) % 360 % 359.999999).toBeCloseTo(0, 5)
    }
  })

  it('shows guesses that settle on the solution of Kepler’s equation', () => {
    for (const planet of PLANETS) {
      const { meanAnomaly, eccentricity, guesses } = working(planet, PLACES[0]!, START).kepler!
      const answer = guesses.at(-1)!
      expect(answer).toBe(solveKepler(meanAnomaly, eccentricity))
      expect(answer - (eccentricity * sin(answer) * 180) / Math.PI).toBeCloseTo(meanAnomaly, 9)
      expect(Math.abs(guesses[1]! - answer)).toBeLessThanOrEqual(Math.abs(guesses[0]! - answer))
    }
  })
})
