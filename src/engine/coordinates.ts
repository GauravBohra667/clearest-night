/**
 * Conversions between the coordinate systems used on sky charts and the
 * height and direction a person actually sees.
 *
 * Reference: Meeus, chapters 11, 13, 16, 21 and 40.
 */
import { asin, atan2, cos, norm180, norm360, sin, tan } from './angles'
import { centuries, julianEphemerisDate, localSiderealTime } from './time'

export interface Observer {
  /** Degrees, north positive. */
  latitude: number
  /** Degrees, east positive. */
  longitude: number
  /** Metres above sea level. Optional because it barely matters here. */
  elevation?: number
}

/** Position against the stars. */
export interface Equatorial {
  /** Right ascension, degrees (0 to 360). */
  ra: number
  /** Declination, degrees (-90 to 90). */
  dec: number
}

/** Position as seen from the ground. */
export interface Horizontal {
  /** Height above the horizon, degrees. Negative means below it. */
  altitude: number
  /** Compass direction, degrees clockwise from true north. */
  azimuth: number
}

/** Ecliptic longitude and latitude to right ascension and declination. */
export function eclipticToEquatorial(lon: number, lat: number, obliquity: number): Equatorial {
  return {
    ra: norm360(atan2(sin(lon) * cos(obliquity) - tan(lat) * sin(obliquity), cos(lon))),
    dec: asin(sin(lat) * cos(obliquity) + cos(lat) * sin(obliquity) * sin(lon)),
  }
}

/**
 * Height and direction in the sky, ignoring the bending of light by the air.
 * The position must be for the current date, not J2000 (see `precess`).
 */
export function toHorizontal(position: Equatorial, observer: Observer, ms: number): Horizontal {
  const hourAngle = norm180(localSiderealTime(ms, observer.longitude) - position.ra)
  const { latitude } = observer
  const altitude = asin(
    sin(latitude) * sin(position.dec) + cos(latitude) * cos(position.dec) * cos(hourAngle),
  )
  const azimuth = norm360(
    atan2(
      -cos(position.dec) * sin(hourAngle),
      sin(position.dec) * cos(latitude) - cos(position.dec) * cos(hourAngle) * sin(latitude),
    ),
  )
  return { altitude, azimuth }
}

/**
 * How much the air lifts an object at this true altitude, degrees
 * (Saemundsson's formula, Meeus 16.4, for average pressure and temperature).
 * Below -1 degree the formula breaks down, so the lift fades out smoothly.
 */
export function refraction(trueAltitude: number): number {
  const h = Math.max(trueAltitude, -1)
  const lift = 1.02 / tan(h + 10.3 / (h + 5.11)) / 60
  // The published formula leaves a tiny negative value overhead.
  const clean = Math.max(0, lift)
  return trueAltitude >= -1 ? clean : (clean * (trueAltitude + 90)) / 89
}

/** Altitude as it looks to the eye, including refraction. */
export const apparentAltitude = (trueAltitude: number): number =>
  trueAltitude + refraction(trueAltitude)

/** Move a J2000 catalogue position to the given date (Meeus 21.2 to 21.4). */
export function precess(position: Equatorial, ms: number): Equatorial {
  const t = centuries(julianEphemerisDate(ms))
  const zeta = (2306.2181 * t + 0.30188 * t * t + 0.017998 * t * t * t) / 3600
  const z = (2306.2181 * t + 1.09468 * t * t + 0.018203 * t * t * t) / 3600
  const theta = (2004.3109 * t - 0.42665 * t * t - 0.041833 * t * t * t) / 3600
  const { ra, dec } = position
  const a = cos(dec) * sin(ra + zeta)
  const b = cos(theta) * cos(dec) * cos(ra + zeta) - sin(theta) * sin(dec)
  const c = sin(theta) * cos(dec) * cos(ra + zeta) + cos(theta) * sin(dec)
  return { ra: norm360(atan2(a, b) + z), dec: asin(c) }
}

/** Height and direction of a star from its J2000 catalogue position. */
export const starToHorizontal = (star: Equatorial, observer: Observer, ms: number): Horizontal =>
  toHorizontal(precess(star, ms), observer, ms)

const EARTH_RADIUS_KM = 6378.137
const POLAR_RATIO = 0.99664719

export interface TopocentricPosition extends Equatorial {
  /** Distance from the observer, km. */
  distanceKm: number
}

/**
 * Shift a position measured from the Earth's centre to the observer on the
 * surface. This moves the Moon by up to one degree, twice its own width.
 */
export function toTopocentric(
  position: Equatorial,
  distanceKm: number,
  observer: Observer,
  ms: number,
): TopocentricPosition {
  const { latitude, longitude, elevation = 0 } = observer
  const u = atan2(POLAR_RATIO * sin(latitude), cos(latitude))
  const height = elevation / 1000 / EARTH_RADIUS_KM
  const rhoSin = POLAR_RATIO * sin(u) + height * sin(latitude)
  const rhoCos = cos(u) + height * cos(latitude)
  const sidereal = localSiderealTime(ms, longitude)

  const x = distanceKm * cos(position.dec) * cos(position.ra) - EARTH_RADIUS_KM * rhoCos * cos(sidereal)
  const y = distanceKm * cos(position.dec) * sin(position.ra) - EARTH_RADIUS_KM * rhoCos * sin(sidereal)
  const z = distanceKm * sin(position.dec) - EARTH_RADIUS_KM * rhoSin
  const distance = Math.hypot(x, y, z)
  return { ra: norm360(atan2(y, x)), dec: asin(z / distance), distanceKm: distance }
}

const COMPASS = [
  'north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west',
] as const
export type CompassPoint = (typeof COMPASS)[number]

export const compassPoint = (azimuth: number): CompassPoint =>
  COMPASS[Math.round(norm360(azimuth) / 45) % 8]!
