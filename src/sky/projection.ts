/**
 * Drawing the sky dome on a flat screen (stereographic projection), as if
 * looking up from the ground. Shapes stay true, and circles stay circles.
 */
import { localSiderealTime, type Equatorial, type Horizontal, type Observer } from '../engine'
import { asin, atan2, cos, norm360, sin, tan } from '../engine/angles'

export type Vector = readonly [x: number, y: number, z: number]
export interface Point { x: number; y: number }

/** Unit vector for a position against the stars. */
export const starVector = ({ ra, dec }: Equatorial): Vector => [cos(dec) * cos(ra), cos(dec) * sin(ra), sin(dec)]
/** Unit vector for a direction from the ground: north, east, up. */
export const groundVector = ({ altitude, azimuth }: Horizontal): Vector => [cos(altitude) * cos(azimuth), cos(altitude) * sin(azimuth), sin(altitude)]
export const toDirection = ([n, e, up]: Vector): Horizontal => ({ altitude: asin(up), azimuth: norm360(atan2(e, n)) })

const dot = (a: Vector, b: Vector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

/** Turns star vectors into ground vectors for one place and moment. */
export function skyTurner({ latitude, longitude }: Observer, ms: number): (v: Vector) => Vector {
  const lst = localSiderealTime(ms, longitude)
  const north: Vector = [-sin(latitude) * cos(lst), -sin(latitude) * sin(lst), cos(latitude)]
  const east: Vector = [-sin(lst), cos(lst), 0]
  const up: Vector = [cos(latitude) * cos(lst), cos(latitude) * sin(lst), sin(latitude)]
  return (v) => [dot(v, north), dot(v, east), dot(v, up)]
}

/** Which way the map faces, and how much of the sky it shows. */
export interface View extends Horizontal {
  /** Degrees of sky across the shorter side. */
  field: number
}

export const FIELD = { min: 12, max: 205 } as const

/** Keep the view on or above the horizon and within the zoom range. */
export const clampView = ({ altitude, azimuth, field }: View): View => ({
  altitude: Math.max(0, Math.min(90, altitude)),
  azimuth: norm360(azimuth),
  field: Math.max(FIELD.min, Math.min(FIELD.max, field)),
})

export interface Camera {
  width: number
  height: number
  /** Null when it's behind you. */
  project: (ground: Vector) => Point | null
  unproject: (point: Point) => Horizontal
  /** Pixels per degree at the centre. */
  scale: number
  /** The horizon: a circle, or a straight line when looking level. */
  horizon: { x: number; y: number; radius: number } | { y: number }
}

export function camera(view: View, width: number, height: number): Camera {
  const { altitude, azimuth, field } = view
  const forward = groundVector(view)
  const right: Vector = [-sin(azimuth), cos(azimuth), 0]
  const up: Vector = [-sin(altitude) * cos(azimuth), -sin(altitude) * sin(azimuth), cos(altitude)]
  const size = Math.min(width, height) / 2 / (2 * tan(field / 4))
  const cx = width / 2
  const cy = height / 2
  const flat = altitude < 0.5
  return {
    width, height,
    scale: (size * Math.PI) / 180,
    project(v) {
      const depth = dot(v, forward)
      if (depth < -0.94) return null
      const k = (2 * size) / (1 + depth)
      return { x: cx + k * dot(v, right), y: cy - k * dot(v, up) }
    },
    unproject({ x, y }) {
      const a = (x - cx) / size
      const b = (cy - y) / size
      const q = a * a + b * b
      const depth = (4 - q) / (4 + q)
      const k = (1 + depth) / 2
      return toDirection([0, 1, 2].map((i) => depth * forward[i]! + k * (a * right[i]! + b * up[i]!)) as unknown as Vector)
    },
    // The front of the horizon lands 2 tan(h/2) below centre and the back 2 tan((180-h)/2) above.
    horizon: flat
      ? { y: cy + 2 * tan(altitude / 2) * size }
      : (() => {
          const below = 2 * tan(altitude / 2) * size
          const above = 2 * tan((180 - altitude) / 2) * size
          return { x: cx, y: cy + (below - above) / 2, radius: (below + above) / 2 }
        })(),
  }
}
