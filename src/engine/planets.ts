/**
 * Planet positions from orbital elements, solving Kepler's equation.
 *
 * Elements: E. M. Standish, "Keplerian Elements for Approximate Positions of
 * the Major Planets", NASA JPL, table 1 (valid 1800 to 2050).
 * https://ssd.jpl.nasa.gov/planets/approx_pos.html
 */
import { RAD, acos, asin, atan2, cos, norm180, norm360, sin } from './angles'
import { precess, toHorizontal, type Equatorial, type Horizontal, type Observer } from './coordinates'
import { centuries, julianEphemerisDate } from './time'

export const PLANETS = ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune'] as const
export type PlanetName = (typeof PLANETS)[number]

/** a (AU), e, i, L, longitude of perihelion, longitude of node (degrees). */
type Elements = readonly [number, number, number, number, number, number]

// prettier-ignore
const ELEMENTS: Record<PlanetName | 'Earth', { at2000: Elements; perCentury: Elements }> = {
  Mercury: { at2000: [0.38709927, 0.20563593, 7.00497902, 252.2503235, 77.45779628, 48.33076593],
         perCentury: [0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081] },
  Venus:   { at2000: [0.72333566, 0.00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255],
         perCentury: [0.0000039, -0.00004107, -0.0007889, 58517.81538729, 0.00268329, -0.27769418] },
  Earth:   { at2000: [1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0],
         perCentury: [0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0] },
  Mars:    { at2000: [1.52371034, 0.0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891],
         perCentury: [0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343] },
  Jupiter: { at2000: [5.202887, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909],
         perCentury: [-0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106] },
  Saturn:  { at2000: [9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448],
         perCentury: [-0.0012506, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794] },
  Uranus:  { at2000: [19.18916464, 0.04725744, 0.77263783, 313.23810451, 170.9542763, 74.01692503],
         perCentury: [-0.00196176, -0.00004397, -0.00242939, 428.48202785, 0.40805281, 0.04240589] },
  Neptune: { at2000: [30.06992276, 0.00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574],
         perCentury: [0.00026291, 0.00005105, 0.00035372, 218.45945325, -0.32241464, -0.00508664] },
}

/**
 * Solve Kepler's equation M = E - e sin E for E with Newton's method.
 * Angles in degrees. Settles in a handful of steps for planetary orbits.
 *
 * @param guesses filled with each guess in degrees, if given
 */
export function solveKepler(meanAnomaly: number, eccentricity: number, guesses?: number[]): number {
  const m = norm180(meanAnomaly) * RAD
  let e = m + eccentricity * Math.sin(m)
  guesses?.push(e / RAD)
  for (let i = 0; i < 30; i++) {
    const step = (e - eccentricity * Math.sin(e) - m) / (1 - eccentricity * Math.cos(e))
    e -= step
    guesses?.push(e / RAD)
    if (Math.abs(step) < 1e-13) break
  }
  return e / RAD
}

/** How far round its orbit a planet is, as if it moved evenly, and how stretched the orbit is. */
export function orbitAt(planet: PlanetName, t: number): { meanAnomaly: number; eccentricity: number } {
  const { at2000, perCentury } = ELEMENTS[planet]
  const at = (i: 1 | 3 | 4) => at2000[i] + perCentury[i] * t
  return { meanAnomaly: norm180(at(3) - at(4)), eccentricity: at(1) }
}

type Vector = readonly [x: number, y: number, z: number]

/** Position relative to the Sun in AU, on the J2000 ecliptic. */
export function heliocentric(planet: PlanetName | 'Earth', t: number): Vector {
  const { at2000, perCentury } = ELEMENTS[planet]
  const at = (i: 0 | 1 | 2 | 3 | 4 | 5) => at2000[i] + perCentury[i] * t
  const a = at(0)
  const e = at(1)
  const inclination = at(2)
  const perihelion = at(4)
  const node = at(5)
  const eccentricAnomaly = solveKepler(at(3) - perihelion, e)
  // Position within the flat plane of the orbit, then tilted into place.
  const x = a * (cos(eccentricAnomaly) - e)
  const y = a * Math.sqrt(1 - e * e) * sin(eccentricAnomaly)
  const w = perihelion - node
  return [
    (cos(w) * cos(node) - sin(w) * sin(node) * cos(inclination)) * x +
      (-sin(w) * cos(node) - cos(w) * sin(node) * cos(inclination)) * y,
    (cos(w) * sin(node) + sin(w) * cos(node) * cos(inclination)) * x +
      (-sin(w) * sin(node) + cos(w) * cos(node) * cos(inclination)) * y,
    sin(w) * sin(inclination) * x + cos(w) * sin(inclination) * y,
  ]
}

const LIGHT_CENTURIES_PER_AU = 0.0057755183 / 36525
const J2000_OBLIQUITY = 23.43928

/** Time light takes to cover this distance, in centuries. */
export const lightDelay = (distanceAu: number): number => distanceAu * LIGHT_CENTURIES_PER_AU

export interface PlanetPosition extends Equatorial {
  /** Distance from the Earth, AU. */
  distanceAu: number
  /** Brightness. Lower is brighter: about -4 for Venus, 6 is the naked-eye limit. */
  magnitude: number
  /** Angle from the Sun in the sky, degrees. */
  elongation: number
  /** Share of the disc that is lit, 0 to 1. */
  illuminated: number
}

/** Position against the stars for the current date. */
export function planetPosition(planet: PlanetName, ms: number): PlanetPosition {
  const t = centuries(julianEphemerisDate(ms))
  const earth = heliocentric('Earth', t)
  let distanceAu = 0
  let sunVector: Vector = [0, 0, 0]
  let x = 0
  let y = 0
  let z = 0
  // We see a planet where it was when the light left it, so step back and repeat.
  for (let i = 0; i < 3; i++) {
    sunVector = heliocentric(planet, t - lightDelay(distanceAu))
    x = sunVector[0] - earth[0]
    y = sunVector[1] - earth[1]
    z = sunVector[2] - earth[2]
    distanceAu = Math.hypot(x, y, z)
  }
  const j2000: Equatorial = {
    ra: norm360(atan2(y * cos(J2000_OBLIQUITY) - z * sin(J2000_OBLIQUITY), x)),
    dec: asin((y * sin(J2000_OBLIQUITY) + z * cos(J2000_OBLIQUITY)) / distanceAu),
  }
  const sunDistance = Math.hypot(...sunVector)
  const earthSun = Math.hypot(...earth)
  const phaseAngle = acos(
    (sunDistance ** 2 + distanceAu ** 2 - earthSun ** 2) / (2 * sunDistance * distanceAu),
  )
  const elongation = acos(
    (earthSun ** 2 + distanceAu ** 2 - sunDistance ** 2) / (2 * earthSun * distanceAu),
  )
  return {
    ...precess(j2000, ms),
    distanceAu,
    magnitude: magnitude(planet, sunDistance, distanceAu, phaseAngle, ringTilt([x, y, z], t)),
    elongation,
    illuminated: (1 + cos(phaseAngle)) / 2,
  }
}

/** How far Saturn's rings are tipped towards us, degrees (Meeus 45.1). */
function ringTilt([x, y, z]: Vector, t: number): number {
  const lon = atan2(y, x)
  const lat = atan2(z, Math.hypot(x, y))
  const inclination = 28.075216 - 0.012998 * t
  // Meeus gives the node for the current date; 1.3967 per century undoes precession.
  const node = 169.50847 + (1.394681 - 1.3967) * t
  return asin(sin(inclination) * cos(lat) * sin(lon - node) - cos(inclination) * sin(lat))
}

/** Visual magnitude (Meeus, chapter 41, Astronomical Almanac expressions). */
function magnitude(planet: PlanetName, sunAu: number, earthAu: number, i: number, tilt: number): number {
  const base = 5 * Math.log10(sunAu * earthAu)
  switch (planet) {
    case 'Mercury': return base - 0.42 + 0.038 * i - 0.000273 * i ** 2 + 0.000002 * i ** 3
    case 'Venus': return base - 4.4 + 0.0009 * i + 0.000239 * i ** 2 - 0.00000065 * i ** 3
    case 'Mars': return base - 1.52 + 0.016 * i
    case 'Jupiter': return base - 9.4 + 0.005 * i
    case 'Saturn': {
      const s = Math.abs(sin(tilt))
      return base - 8.88 + 0.044 * i - 2.6 * s + 1.25 * s * s
    }
    case 'Uranus': return base - 7.19
    case 'Neptune': return base - 6.87
  }
}

/** True height and direction of a planet. */
export const planetHorizontal = (planet: PlanetName, ms: number, observer: Observer): Horizontal =>
  toHorizontal(planetPosition(planet, ms), observer, ms)
