/**
 * The slow nodding of the Earth's axis, and the tilt of the axis.
 * Short series, good to about 0.5 arcseconds (Meeus, chapter 22).
 */
import { cos, sin } from './angles'

export interface Nutation {
  /** Shift along the ecliptic, degrees. */
  longitude: number
  /** Change in the tilt of the axis, degrees. */
  obliquity: number
}

export function nutation(t: number): Nutation {
  const node = 125.04452 - 1934.136261 * t
  const sunLongitude = 280.4665 + 36000.7698 * t
  const moonLongitude = 218.3165 + 481267.8813 * t
  return {
    longitude:
      (-17.2 * sin(node) -
        1.32 * sin(2 * sunLongitude) -
        0.23 * sin(2 * moonLongitude) +
        0.21 * sin(2 * node)) /
      3600,
    obliquity:
      (9.2 * cos(node) +
        0.57 * cos(2 * sunLongitude) +
        0.1 * cos(2 * moonLongitude) -
        0.09 * cos(2 * node)) /
      3600,
  }
}

/** Mean tilt of the Earth's axis, degrees (Meeus 22.2). */
export const meanObliquity = (t: number): number =>
  23 + 26 / 60 + (21.448 - 46.815 * t - 0.00059 * t * t + 0.001813 * t * t * t) / 3600

export const trueObliquity = (t: number): number => meanObliquity(t) + nutation(t).obliquity
