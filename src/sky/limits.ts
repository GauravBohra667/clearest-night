/**
 * The faintest thing you can see, from how dark your sky is, the Moon,
 * twilight and height. Magnitudes run backwards: bigger numbers are fainter.
 */
import { cos, sin } from '../engine/angles'

export type SkyLevel = 'city' | 'town' | 'village' | 'country'

/**
 * Faintest star visible overhead on a moonless night. Rough figures for each
 * kind of place, chosen to match the Bortle scale (Sky & Telescope, 2001).
 */
export const FAINTEST_STAR: Record<SkyLevel, number> = { city: 4, town: 5, village: 5.8, country: 6.5 }

/** Sky brightness, magnitudes per square arcsecond, to nanolamberts and back (Garstang 1989). */
export const toNanolamberts = (surface: number): number => 34.08 * Math.exp(20.7233 - 0.92104 * surface)
export const fromNanolamberts = (nl: number): number => (20.7233 - Math.log(nl / 34.08)) / 0.92104

/** Faintest star visible against a sky of this brightness, and the reverse (Schaefer 1990, as widely simplified). */
export const starLimit = (surface: number): number => 7.93 - 5 * Math.log10(10 ** (4.316 - surface / 5) + 1)
export const surfaceFor = (limit: number): number => 5 * (4.316 - Math.log10(10 ** ((7.93 - limit) / 5) - 1))

/** Light lost per thickness of air, magnitudes: typical for clear air near sea level. */
const EXTINCTION = 0.25

/** How much more air you look through than straight up (Kasten and Young 1989). */
export function airMass(altitude: number): number {
  const h = Math.max(0, altitude)
  return 1 / (sin(h) + 0.50572 * (h + 6.07995) ** -1.6364)
}

/** Dimming compared with straight up, magnitudes. */
export const dimming = (altitude: number): number => EXTINCTION * (airMass(altitude) - 1)

/**
 * Extra sky brightness from the Moon, nanolamberts (Krisciunas and Schaefer
 * 1991, equations 3, 15, 20 and 21). Good to about a quarter either way.
 *
 * @param phaseAngle 0 for a full Moon, 180 for new
 * @param apart angle between the Moon and the patch of sky
 */
export function moonlight(phaseAngle: number, apart: number, moonAltitude: number, altitude: number, extinction = EXTINCTION): number {
  if (moonAltitude <= 0) return 0
  const brightness = 10 ** (-0.4 * (3.84 + 0.026 * Math.abs(phaseAngle) + 4e-9 * phaseAngle ** 4))
  // The formula is not meant for the glare right beside the Moon.
  const rho = Math.max(5, apart)
  const scatter = 10 ** 5.36 * (1.06 + cos(rho) ** 2) + 10 ** (6.15 - rho / 40)
  const path = (h: number) => (1 - 0.96 * cos(Math.max(0, h)) ** 2) ** -0.5
  return scatter * brightness * 10 ** (-0.4 * extinction * path(moonAltitude)) * (1 - 10 ** (-0.4 * extinction * path(altitude)))
}

/**
 * Faintest star while the Sun's light lingers, by the Sun's height. Rounded
 * from everyday experience: first bright stars after 6 degrees, most by 12.
 */
const TWILIGHT: ReadonlyArray<readonly [sun: number, limit: number]> = [[-18, 9], [-15, 5.8], [-12, 4.3], [-9, 2.8], [-6, 0.5], [-1, -3.5], [0, -5]]

export function twilightLimit(sunAltitude: number): number {
  if (sunAltitude <= TWILIGHT[0]![0]) return Infinity
  for (let i = 1; i < TWILIGHT.length; i++) {
    const [x1, y1] = TWILIGHT[i]!
    if (sunAltitude > x1) continue
    const [x0, y0] = TWILIGHT[i - 1]!
    return y0 + ((y1 - y0) * (sunAltitude - x0)) / (x1 - x0)
  }
  return -5
}

export interface MoonInSky {
  altitude: number
  azimuth: number
  phaseAngle: number
}

/** Faintest star visible at this height, in magnitudes as they'd look overhead. */
export function faintestAt(sky: SkyLevel, sunAltitude: number, moon: MoonInSky, altitude: number, apart: number): number {
  const background = toNanolamberts(surfaceFor(FAINTEST_STAR[sky])) + moonlight(moon.phaseAngle, apart, moon.altitude, altitude)
  return Math.min(starLimit(fromNanolamberts(background)), twilightLimit(sunAltitude)) - dimming(altitude)
}
