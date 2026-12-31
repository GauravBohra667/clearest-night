/** Position of the Sun to about 0.01 degrees (Meeus, chapter 25). */
import { cos, norm360, sin } from './angles'
import { eclipticToEquatorial, toHorizontal, type Equatorial, type Horizontal, type Observer } from './coordinates'
import { nutation, trueObliquity } from './nutation'
import { centuries, julianEphemerisDate } from './time'

export interface SunPosition extends Equatorial {
  /** Apparent ecliptic longitude, degrees. */
  longitude: number
  /** Distance from the Earth, astronomical units. */
  distanceAu: number
}

export function sunPosition(ms: number): SunPosition {
  const t = centuries(julianEphemerisDate(ms))
  const meanLongitude = 280.46646 + 36000.76983 * t + 0.0003032 * t * t
  const anomaly = 357.52911 + 35999.05029 * t - 0.0001537 * t * t
  const eccentricity = 0.016708634 - 0.000042037 * t - 0.0000001267 * t * t
  const centre =
    (1.914602 - 0.004817 * t - 0.000014 * t * t) * sin(anomaly) +
    (0.019993 - 0.000101 * t) * sin(2 * anomaly) +
    0.000289 * sin(3 * anomaly)
  const distanceAu =
    (1.000001018 * (1 - eccentricity ** 2)) / (1 + eccentricity * cos(anomaly + centre))
  // -0.00569 allows for the Earth's motion while the light was on its way.
  const longitude = norm360(meanLongitude + centre - 0.00569 + nutation(t).longitude)
  return { ...eclipticToEquatorial(longitude, 0, trueObliquity(t)), longitude, distanceAu }
}

/** True height and direction of the Sun's centre. */
export const sunHorizontal = (ms: number, observer: Observer): Horizontal =>
  toHorizontal(sunPosition(ms), observer, ms)

export const sunAltitude = (ms: number, observer: Observer): number =>
  sunHorizontal(ms, observer).altitude
