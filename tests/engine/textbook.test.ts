/** Worked examples from Jean Meeus, Astronomical Algorithms, 2nd edition. */
import { describe, expect, it } from 'vitest'
import {
  centuries, deltaT, greenwichMeanSiderealTime, greenwichSiderealTime, julianDate, meanObliquity,
  moonEcliptic, moonPhase, moonPosition, nutation, precess, refraction, solveKepler, sunPosition, toHorizontal,
} from './engine'
import { fromJde } from './helpers'

const hms = (h: number, m: number, s: number) => (h + m / 60 + s / 3600) * 15

describe('time', () => {
  it('Julian date, example 7.a (launch of Sputnik)', () => {
    expect(julianDate(Date.UTC(1957, 9, 4, 19, 26, 24))).toBeCloseTo(2436116.31, 6)
  })
  it('sidereal time, examples 12.a and 12.b', () => {
    const midnight = Date.UTC(1987, 3, 10)
    expect(greenwichMeanSiderealTime(julianDate(midnight))).toBeCloseTo(197.693195, 5)
    expect(greenwichSiderealTime(midnight)).toBeCloseTo(hms(13, 10, 46.1351), 4)
    expect(greenwichMeanSiderealTime(julianDate(Date.UTC(1987, 3, 10, 19, 21)))).toBeCloseTo(128.7378734, 5)
  })
  it('Delta T is close to the observed 69 seconds today and never jumps', () => {
    expect(deltaT(Date.UTC(2026, 0, 1))).toBeCloseTo(69.1, 0)
    for (let year = 1975; year < 2050; year++) {
      expect(Math.abs(deltaT(Date.UTC(year + 1, 0, 1)) - deltaT(Date.UTC(year, 0, 1)))).toBeLessThan(1)
    }
  })
})

describe('the tilt and wobble of the Earth', () => {
  it('nutation and obliquity, example 22.a', () => {
    const t = centuries(2446895.5)
    expect(nutation(t).longitude * 3600).toBeCloseTo(-3.788, 0)
    expect(nutation(t).obliquity * 3600).toBeCloseTo(9.443, 0)
    expect(meanObliquity(t)).toBeCloseTo(23.4409463, 5)
  })
  it('precession of Theta Persei, example 21.b', () => {
    const moved = precess({ ra: 41.054063, dec: 49.22775 }, fromJde(2462088.69))
    expect(moved.ra).toBeCloseTo(41.547214, 4)
    expect(moved.dec).toBeCloseTo(49.348483, 4)
  })
})

describe('height and direction', () => {
  it('Venus from Washington, example 13.b', () => {
    const seen = toHorizontal(
      { ra: hms(23, 9, 16.641), dec: -(6 + 43 / 60 + 11.61 / 3600) },
      { latitude: 38 + 55 / 60 + 17 / 3600, longitude: -(77 + 3 / 60 + 56 / 3600) },
      Date.UTC(1987, 3, 10, 19, 21),
    )
    expect(seen.altitude).toBeCloseTo(15.1249, 3)
    // Meeus counts direction from the south; we count from the north.
    expect(seen.azimuth).toBeCloseTo(68.0337 + 180, 3)
  })
  it('refraction, example 16.a', () => {
    expect(refraction(0.5541) * 60).toBeCloseTo(24.618, 2)
  })
  it('refraction is about half a degree at the horizon and nothing overhead', () => {
    expect(refraction(0) * 60).toBeGreaterThan(28)
    expect(refraction(0) * 60).toBeLessThan(35)
    expect(refraction(90)).toBeCloseTo(0, 3)
    expect(refraction(-90)).toBeCloseTo(0, 6)
    for (let h = -89; h < 90; h += 0.25) expect(refraction(h)).toBeGreaterThanOrEqual(0)
  })
})

describe('Sun, Moon and orbits', () => {
  it('Sun, example 25.a', () => {
    const sun = sunPosition(fromJde(2448908.5))
    expect(sun.ra).toBeCloseTo(198.38083, 3)
    expect(sun.dec).toBeCloseTo(-7.78507, 3)
    expect(sun.distanceAu).toBeCloseTo(0.99766, 4)
  })
  it('Moon, example 47.a', () => {
    const { longitude, latitude, distanceKm } = moonEcliptic(centuries(2448724.5))
    expect(longitude).toBeCloseTo(133.162655, 5)
    expect(latitude).toBeCloseTo(-3.229126, 5)
    expect(distanceKm).toBeCloseTo(368409.7, 0)
    const moon = moonPosition(fromJde(2448724.5))
    expect(moon.ra).toBeCloseTo(134.68847, 3)
    expect(moon.dec).toBeCloseTo(13.768368, 3)
  })
  it('fraction of the Moon lit, example 48.a', () => {
    expect(moonPhase(fromJde(2448724.5)).illuminated).toBeCloseTo(0.6786, 3)
  })
  it("Kepler's equation, examples from chapter 30", () => {
    expect(solveKepler(5, 0.1)).toBeCloseTo(5.554589, 6)
    expect(solveKepler(2, 0.99)).toBeCloseTo(32.361007, 5)
  })
  it("Kepler's equation holds for every planet-like orbit", () => {
    for (let e = 0; e <= 0.95; e += 0.05) {
      for (let m = -180; m <= 180; m += 7) {
        const solved = solveKepler(m, e)
        const back = solved - (e * Math.sin((solved * Math.PI) / 180) * 180) / Math.PI
        expect(Math.abs(back - m) % 360).toBeCloseTo(0, 9)
      }
    }
  })
})
