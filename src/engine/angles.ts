/** Small angle helpers. The engine works in degrees and converts at the edges. */

export const RAD = Math.PI / 180
export const DEG = 180 / Math.PI

export const sin = (deg: number): number => Math.sin(deg * RAD)
export const cos = (deg: number): number => Math.cos(deg * RAD)
export const tan = (deg: number): number => Math.tan(deg * RAD)
export const asin = (x: number): number => Math.asin(Math.max(-1, Math.min(1, x))) * DEG
export const acos = (x: number): number => Math.acos(Math.max(-1, Math.min(1, x))) * DEG
export const atan2 = (y: number, x: number): number => Math.atan2(y, x) * DEG

/** Wrap to 0 <= angle < 360. */
export function norm360(deg: number): number {
  const wrapped = deg % 360
  return wrapped < 0 ? wrapped + 360 : wrapped
}

/** Wrap to -180 < angle <= 180. */
export function norm180(deg: number): number {
  const wrapped = norm360(deg)
  return wrapped > 180 ? wrapped - 360 : wrapped
}

/** Angle between two directions given as longitude-like and latitude-like angles. */
export function separation(lon1: number, lat1: number, lon2: number, lat2: number): number {
  // The haversine form stays accurate for very small separations.
  const h =
    sin((lat2 - lat1) / 2) ** 2 + cos(lat1) * cos(lat2) * sin((lon2 - lon1) / 2) ** 2
  return 2 * asin(Math.sqrt(h))
}
