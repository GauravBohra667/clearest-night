/**
 * Time scales. The engine takes instants as Unix milliseconds (UTC) and never
 * reads the system clock itself.
 *
 * Reference: Meeus, Astronomical Algorithms, 2nd ed., chapters 7, 10 and 12.
 */
import { cos, norm360 } from './angles'
import { nutation, trueObliquity } from './nutation'

export const MINUTE = 60_000
export const HOUR = 60 * MINUTE
export const DAY = 24 * HOUR

const UNIX_EPOCH_JD = 2440587.5
export const J2000 = 2451545.0

/** Julian Date (UTC) for a Unix time in milliseconds. */
export const julianDate = (ms: number): number => ms / DAY + UNIX_EPOCH_JD

/** Unix time in milliseconds for a Julian Date. */
export const fromJulianDate = (jd: number): number => (jd - UNIX_EPOCH_JD) * DAY

/**
 * Delta T (TT - UT) in seconds: how far clocks have drifted from the Earth's
 * spin. Rounded observed values; the entry after 2025 assumes little change.
 */
const DELTA_T: ReadonlyArray<readonly [year: number, seconds: number]> = [
  [1980, 50.5], [1985, 54.3], [1990, 56.9], [1995, 60.8], [2000, 63.8],
  [2005, 64.7], [2010, 66.1], [2015, 67.6], [2020, 69.4], [2025, 69.1], [2035, 69.5],
]

export function deltaT(ms: number): number {
  const year = 2000 + (julianDate(ms) - J2000) / 365.25
  const first = DELTA_T[0]!
  const last = DELTA_T[DELTA_T.length - 1]!
  if (year <= first[0]) return first[1]
  if (year >= last[0]) return last[1]
  const i = DELTA_T.findIndex(([y]) => y > year)
  const [y0, s0] = DELTA_T[i - 1]!
  const [y1, s1] = DELTA_T[i]!
  return s0 + ((s1 - s0) * (year - y0)) / (y1 - y0)
}

/** Julian Ephemeris Date: the even time scale planets and the Moon move on. */
export const julianEphemerisDate = (ms: number): number => julianDate(ms) + deltaT(ms) / 86400

/** Centuries of 36525 days since J2000. */
export const centuries = (jd: number): number => (jd - J2000) / 36525

/** Greenwich mean sidereal time in degrees (Meeus 12.4). */
export function greenwichMeanSiderealTime(jd: number): number {
  const t = centuries(jd)
  return norm360(
    280.46061837 +
      360.98564736629 * (jd - J2000) +
      0.000387933 * t * t -
      (t * t * t) / 38710000,
  )
}

/** Greenwich apparent sidereal time in degrees: mean time plus the nutation wobble. */
export function greenwichSiderealTime(ms: number): number {
  const t = centuries(julianEphemerisDate(ms))
  return norm360(
    greenwichMeanSiderealTime(julianDate(ms)) + nutation(t).longitude * cos(trueObliquity(t)),
  )
}

/** Local apparent sidereal time in degrees. Longitude is positive east. */
export const localSiderealTime = (ms: number, longitude: number): number =>
  norm360(greenwichSiderealTime(ms) + longitude)
