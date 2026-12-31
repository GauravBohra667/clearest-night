/**
 * The steps behind one height and direction, for showing people the maths.
 * Every number comes from the functions the app itself uses.
 */
import { norm180 } from './angles'
import { refraction, toHorizontal, toTopocentric, type Equatorial, type Observer } from './coordinates'
import { moonPosition } from './moon'
import { PLANETS, lightDelay, orbitAt, planetPosition, solveKepler, type PlanetName } from './planets'
import { sunPosition } from './sun'
import { centuries, deltaT, greenwichSiderealTime, julianDate, julianEphemerisDate, localSiderealTime } from './time'

export const BODIES = ['Sun', 'Moon', ...PLANETS] as const
export type Body = (typeof BODIES)[number]

export interface Working {
  julianDate: number
  /** Seconds. */
  deltaT: number
  greenwich: number
  local: number
  position: Equatorial
  hourAngle: number
  altitude: number
  azimuth: number
  /** Lift from the air, degrees. */
  refraction: number
  /** Planets only: Kepler's equation, with each of Newton's guesses in degrees. */
  kepler: { meanAnomaly: number; eccentricity: number; guesses: number[]; distanceAu: number } | null
  /** Moon only: how far it moves because you're on the surface, not at the Earth's centre. */
  parallax: number | null
}

export function working(body: Body, observer: Observer, ms: number): Working {
  let position: Equatorial
  let kepler: Working['kepler'] = null
  let parallax: number | null = null
  if (body === 'Sun') position = sunPosition(ms)
  else if (body === 'Moon') {
    const centre = moonPosition(ms)
    position = toTopocentric(centre, centre.distanceKm, observer, ms)
    parallax = toHorizontal(centre, observer, ms).altitude - toHorizontal(position, observer, ms).altitude
  } else {
    const planet = planetPosition(body as PlanetName, ms)
    position = planet
    const orbit = orbitAt(body as PlanetName, centuries(julianEphemerisDate(ms)) - lightDelay(planet.distanceAu))
    const guesses: number[] = []
    solveKepler(orbit.meanAnomaly, orbit.eccentricity, guesses)
    kepler = { ...orbit, guesses, distanceAu: planet.distanceAu }
  }
  const local = localSiderealTime(ms, observer.longitude)
  const { altitude, azimuth } = toHorizontal(position, observer, ms)
  return {
    julianDate: julianDate(ms), deltaT: deltaT(ms), greenwich: greenwichSiderealTime(ms), local,
    position: { ra: position.ra, dec: position.dec }, hourAngle: norm180(local - position.ra),
    altitude, azimuth, refraction: refraction(altitude), kepler, parallax,
  }
}
