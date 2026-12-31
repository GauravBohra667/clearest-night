/**
 * Position and phase of the Moon, using the main terms of the ELP-2000/82
 * lunar theory as given by Meeus (chapters 47 and 48).
 */
import { acos, asin, cos, norm360, separation, sin } from './angles'
import {
  eclipticToEquatorial, toHorizontal, toTopocentric,
  type Equatorial, type Horizontal, type Observer,
} from './coordinates'
import { nutation, trueObliquity } from './nutation'
import { sunPosition } from './sun'
import { centuries, julianEphemerisDate } from './time'

/** Multiples of D, M, M', F, then longitude (1e-6 deg) and distance (1e-3 km). */
// prettier-ignore
const LONGITUDE_DISTANCE: ReadonlyArray<readonly [number, number, number, number, number, number]> = [
  [0,0,1,0,6288774,-20905355],[2,0,-1,0,1274027,-3699111],[2,0,0,0,658314,-2955968],
  [0,0,2,0,213618,-569925],[0,1,0,0,-185116,48888],[0,0,0,2,-114332,-3149],
  [2,0,-2,0,58793,246158],[2,-1,-1,0,57066,-152138],[2,0,1,0,53322,-170733],
  [2,-1,0,0,45758,-204586],[0,1,-1,0,-40923,-129620],[1,0,0,0,-34720,108743],
  [0,1,1,0,-30383,104755],[2,0,0,-2,15327,10321],[0,0,1,2,-12528,0],
  [0,0,1,-2,10980,79661],[4,0,-1,0,10675,-34782],[0,0,3,0,10034,-23210],
  [4,0,-2,0,8548,-21636],[2,1,-1,0,-7888,24208],[2,1,0,0,-6766,30824],
  [1,0,-1,0,-5163,-8379],[1,1,0,0,4987,-16675],[2,-1,1,0,4036,-12831],
  [2,0,2,0,3994,-10445],[4,0,0,0,3861,-11650],[2,0,-3,0,3665,14403],
  [0,1,-2,0,-2689,-7003],[2,0,-1,2,-2602,0],[2,-1,-2,0,2390,10056],
  [1,0,1,0,-2348,6322],[2,-2,0,0,2236,-9884],[0,1,2,0,-2120,5751],
  [0,2,0,0,-2069,0],[2,-2,-1,0,2048,-4950],[2,0,1,-2,-1773,4130],
  [2,0,0,2,-1595,0],[4,-1,-1,0,1215,-3958],[0,0,2,2,-1110,0],
  [3,0,-1,0,-892,3258],[2,1,1,0,-810,2616],[4,-1,-2,0,759,-1897],
  [0,2,-1,0,-713,-2117],[2,2,-1,0,-700,2354],[2,1,-2,0,691,0],
  [2,-1,0,-2,596,0],[4,0,1,0,549,-1423],[0,0,4,0,537,-1117],
  [4,-1,0,0,520,-1571],[1,0,-2,0,-487,-1739],[2,1,0,-2,-399,0],
  [0,0,2,-2,-381,-4421],[1,1,1,0,351,0],[3,0,-2,0,-340,0],
  [4,0,-3,0,330,0],[2,-1,2,0,327,0],[0,2,1,0,-323,1165],
  [1,1,-1,0,299,0],[2,0,3,0,294,0],[2,0,-1,-2,0,8752],
]

/** Multiples of D, M, M', F, then latitude (1e-6 deg). */
// prettier-ignore
const LATITUDE: ReadonlyArray<readonly [number, number, number, number, number]> = [
  [0,0,0,1,5128122],[0,0,1,1,280602],[0,0,1,-1,277693],[2,0,0,-1,173237],
  [2,0,-1,1,55413],[2,0,-1,-1,46271],[2,0,0,1,32573],[0,0,2,1,17198],
  [2,0,1,-1,9266],[0,0,2,-1,8822],[2,-1,0,-1,8216],[2,0,-2,-1,4324],
  [2,0,1,1,4200],[2,1,0,-1,-3359],[2,-1,-1,1,2463],[2,-1,0,1,2211],
  [2,-1,-1,-1,2065],[0,1,-1,-1,-1870],[4,0,-1,-1,1828],[0,1,0,1,-1794],
  [0,0,0,3,-1749],[0,1,-1,1,-1565],[1,0,0,1,-1491],[0,1,1,1,-1475],
  [0,1,1,-1,-1410],[0,1,0,-1,-1344],[1,0,0,-1,-1335],[0,0,3,1,1107],
  [4,0,0,-1,1021],[4,0,-1,1,833],[0,0,1,-3,777],[4,0,-2,1,671],
  [2,0,0,-3,607],[2,0,2,-1,596],[2,-1,1,-1,491],[2,0,-2,1,-451],
  [0,0,3,-1,439],[2,0,2,1,422],[2,0,-3,-1,421],[2,1,-1,1,-366],
  [2,1,0,1,-351],[4,0,0,1,331],[2,-1,1,1,315],[2,-2,0,-1,302],
  [0,0,1,3,-283],[2,1,1,-1,-229],[1,1,0,-1,223],[1,1,0,1,223],
  [0,1,-2,-1,-220],[2,1,-1,-1,-220],[1,0,1,1,-185],[2,-1,-2,-1,181],
  [0,1,2,1,-177],[4,0,-2,-1,176],[4,-1,-1,-1,166],[1,0,1,-1,-164],
  [4,0,1,-1,132],[1,0,-1,-1,-119],[4,-1,0,-1,115],[2,-2,0,1,107],
]

const MOON_RADIUS_KM = 1737.4
const AU_KM = 149597870.7

export interface MoonEcliptic {
  /** Longitude before the nutation correction, degrees. */
  longitude: number
  latitude: number
  distanceKm: number
}

/** Position measured from the centre of the Earth, `t` centuries from J2000. */
export function moonEcliptic(t: number): MoonEcliptic {
  const t2 = t * t
  const t3 = t2 * t
  const t4 = t3 * t
  const L = 218.3164477 + 481267.88123421 * t - 0.0015786 * t2 + t3 / 538841 - t4 / 65194000
  const D = 297.8501921 + 445267.1114034 * t - 0.0018819 * t2 + t3 / 545868 - t4 / 113065000
  const M = 357.5291092 + 35999.0502909 * t - 0.0001536 * t2 + t3 / 24490000
  const Mm = 134.9633964 + 477198.8675055 * t + 0.0087414 * t2 + t3 / 69699 - t4 / 14712000
  const F = 93.272095 + 483202.0175233 * t - 0.0036539 * t2 - t3 / 3526000 + t4 / 863310000
  const a1 = 119.75 + 131.849 * t
  const a2 = 53.09 + 479264.29 * t
  const a3 = 313.45 + 481266.484 * t
  // Terms with the Sun's anomaly shrink as the Earth's orbit grows rounder.
  const e = 1 - 0.002516 * t - 0.0000074 * t2
  const scale = (m: number) => e ** Math.abs(m)

  let sumL = 3958 * sin(a1) + 1962 * sin(L - F) + 318 * sin(a2)
  let sumR = 0
  for (const [d, m, mm, f, l, r] of LONGITUDE_DISTANCE) {
    const angle = d * D + m * M + mm * Mm + f * F
    sumL += l * scale(m) * sin(angle)
    sumR += r * scale(m) * cos(angle)
  }
  let sumB =
    -2235 * sin(L) + 382 * sin(a3) + 175 * sin(a1 - F) + 175 * sin(a1 + F) +
    127 * sin(L - Mm) - 115 * sin(L + Mm)
  for (const [d, m, mm, f, b] of LATITUDE) {
    sumB += b * scale(m) * sin(d * D + m * M + mm * Mm + f * F)
  }
  return {
    longitude: norm360(L + sumL / 1e6),
    latitude: sumB / 1e6,
    distanceKm: 385000.56 + sumR / 1000,
  }
}

export interface MoonPosition extends Equatorial {
  longitude: number
  latitude: number
  distanceKm: number
}

/** Position against the stars, measured from the centre of the Earth. */
export function moonPosition(ms: number): MoonPosition {
  const t = centuries(julianEphemerisDate(ms))
  const { longitude, latitude, distanceKm } = moonEcliptic(t)
  const apparent = norm360(longitude + nutation(t).longitude)
  return {
    ...eclipticToEquatorial(apparent, latitude, trueObliquity(t)),
    longitude: apparent,
    latitude,
    distanceKm,
  }
}

export interface MoonHorizontal extends Horizontal {
  distanceKm: number
  /** Half the Moon's apparent width, degrees. */
  semidiameter: number
}

/** True height and direction of the Moon's centre for someone on the surface. */
export function moonHorizontal(ms: number, observer: Observer): MoonHorizontal {
  const centre = moonPosition(ms)
  const local = toTopocentric(centre, centre.distanceKm, observer, ms)
  return {
    ...toHorizontal(local, observer, ms),
    distanceKm: local.distanceKm,
    semidiameter: asin(MOON_RADIUS_KM / local.distanceKm),
  }
}

export type PhaseName =
  | 'New moon' | 'Waxing crescent' | 'First quarter' | 'Waxing gibbous'
  | 'Full moon' | 'Waning gibbous' | 'Last quarter' | 'Waning crescent'

export interface MoonPhase {
  name: PhaseName
  /** Share of the visible face that is lit, 0 to 1. */
  illuminated: number
  /** Angle ahead of the Sun: 0 new, 90 first quarter, 180 full, 270 last quarter. */
  elongation: number
  waxing: boolean
}

/** Half a day of the Moon's movement: how long we call it exactly "full" or "new". */
const PHASE_TOLERANCE = 6.1

export function phaseName(elongation: number): PhaseName {
  const near = (target: number) => Math.abs(((elongation - target + 540) % 360) - 180) <= PHASE_TOLERANCE
  if (near(0)) return 'New moon'
  if (near(90)) return 'First quarter'
  if (near(180)) return 'Full moon'
  if (near(270)) return 'Last quarter'
  if (elongation < 90) return 'Waxing crescent'
  if (elongation < 180) return 'Waxing gibbous'
  if (elongation < 270) return 'Waning gibbous'
  return 'Waning crescent'
}

export function moonPhase(ms: number): MoonPhase {
  const moon = moonPosition(ms)
  const sun = sunPosition(ms)
  const elongation = norm360(moon.longitude - sun.longitude)
  const apart = separation(moon.ra, moon.dec, sun.ra, sun.dec)
  const sunKm = sun.distanceAu * AU_KM
  // Sun-Moon-Earth angle, from the triangle joining all three (Meeus 48.3).
  const sunMoonKm = Math.sqrt(
    sunKm ** 2 + moon.distanceKm ** 2 - 2 * sunKm * moon.distanceKm * cos(apart),
  )
  const phaseAngle = acos(
    (moon.distanceKm ** 2 + sunMoonKm ** 2 - sunKm ** 2) / (2 * moon.distanceKm * sunMoonKm),
  )
  return {
    name: phaseName(elongation),
    illuminated: (1 + cos(phaseAngle)) / 2,
    elongation,
    waxing: elongation < 180,
  }
}
