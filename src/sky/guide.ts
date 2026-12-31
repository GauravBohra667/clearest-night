/** Plain directions: which way to face, how high, and a bright star to start from. */
import { compassPoint, precess, toHorizontal, type Horizontal, type Observer } from '../engine'
import { cos, norm180, separation } from '../engine/angles'
import type { Star } from './data'

/** A fist held at arm's length covers about 10 degrees. */
export function handWidths(degrees: number): string {
  if (degrees < 1.5) return 'a finger-width'
  if (degrees < 3.5) return 'two finger-widths'
  if (degrees < 7.5) return 'three finger-widths'
  const fists = Math.round(degrees / 5) / 2
  if (fists <= 1) return 'one fist'
  const whole = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'][Math.floor(fists)]!
  return fists % 1 ? `${whole} and a half fists` : `${whole} fists`
}

export const whereToLook = ({ altitude, azimuth }: Horizontal): string =>
  altitude >= 80
    ? 'Almost straight overhead'
    : `Face ${compassPoint(azimuth)} and look ${handWidths(altitude)} up from the horizon (${Math.round(altitude)}°)`

/** Which way to go from one point to another as you face them. */
export function sideOf(from: Horizontal, to: Horizontal): string {
  const up = to.altitude - from.altitude
  const right = norm180(to.azimuth - from.azimuth) * cos((from.altitude + to.altitude) / 2)
  const vertical = up > 0 ? 'above' : 'below'
  const sideways = right > 0 ? 'right' : 'left'
  const slope = Math.abs(up) / (Math.abs(up) + Math.abs(right))
  if (slope > 0.75) return vertical
  if (slope < 0.25) return `to the ${sideways} of`
  return `${vertical} and to the ${sideways} of`
}

const MAX_HOP = 25
/** Everyone can find these, even from a town. */
const GUIDE_MAGNITUDE = 2.6

/** "about one fist above and to the left of the bright star Aldebaran in Taurus", or null if nothing bright is near. */
export function nearestGuide(target: Horizontal, stars: Star[], observer: Observer, ms: number, not?: string): string | null {
  let best: { cost: number; apart: number; star: Star; at: Horizontal } | null = null
  for (const star of stars) {
    // Sorted brightest first.
    if (star.magnitude > GUIDE_MAGNITUDE) break
    if (!star.name || star.name === not) continue
    const at = toHorizontal(precess(star, ms), observer, ms)
    if (at.altitude < 8) continue
    const apart = separation(at.azimuth, at.altitude, target.azimuth, target.altitude)
    // Prefer a brighter star unless a fainter one is much closer.
    const cost = apart + 3 * star.magnitude
    if (apart <= MAX_HOP && (!best || cost < best.cost)) best = { cost, apart, star, at }
  }
  if (!best) return null
  const star = `the bright star ${best.star.name} in ${best.star.constellation}`
  if (best.apart < 0.7) return `right beside ${star}`
  // Left and right stop meaning much when you're looking straight up.
  if (Math.max(best.at.altitude, target.altitude) > 78) return `about ${handWidths(best.apart)} from ${star}`
  return `about ${handWidths(best.apart)} ${sideOf(best.at, target)} ${star}`
}
