/** Finding the moments when something crosses a given height. */
import { MINUTE } from './time'

export interface Crossing {
  ms: number
  direction: 'up' | 'down'
}

const STEP = 10 * MINUTE
/** Stop refining at a tenth of a second. */
const PRECISION = 100

/** Narrow down a sign change between a and b by repeated halving. */
function bisect(f: (ms: number) => number, a: number, b: number): number {
  const startsPositive = f(a) >= 0
  while (b - a > PRECISION) {
    const middle = (a + b) / 2
    if (f(middle) >= 0 === startsPositive) a = middle
    else b = middle
  }
  return (a + b) / 2
}

/** Time of the peak of `f` between a and b, assuming one smooth peak. */
export function findPeak(f: (ms: number) => number, a: number, b: number): number {
  while (b - a > 1000) {
    const third = (b - a) / 3
    if (f(a + third) < f(b - third)) a += third
    else b -= third
  }
  return (a + b) / 2
}

/**
 * Every moment between start and end when `f` changes sign, in order.
 *
 * Near the poles the Sun or Moon may only just touch the horizon, crossing it
 * twice within minutes. Turning points between samples are checked for this.
 */
export function findCrossings(f: (ms: number) => number, start: number, end: number): Crossing[] {
  const count = Math.max(2, Math.ceil((end - start) / STEP))
  const times = Array.from({ length: count + 1 }, (_, i) => start + ((end - start) * i) / count)
  const values = times.map(f)
  const points: Array<{ ms: number; value: number }> = [{ ms: times[0]!, value: values[0]! }]

  for (let i = 1; i <= count; i++) {
    const before = values[i - 1]!
    const here = values[i]!
    const after = values[i + 1]
    points.push({ ms: times[i]!, value: here })
    if (after === undefined) continue
    const isPeak = here > before && here >= after && here < 0
    const isDip = here < before && here <= after && here >= 0
    if (isPeak || isDip) {
      const sign = isPeak ? 1 : -1
      const ms = findPeak((x) => sign * f(x), times[i - 1]!, times[i + 1]!)
      points.push({ ms, value: f(ms) })
    }
  }
  points.sort((a, b) => a.ms - b.ms)

  const crossings: Crossing[] = []
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!
    const b = points[i]!
    if (a.value >= 0 === b.value >= 0) continue
    crossings.push({ ms: bisect(f, a.ms, b.ms), direction: b.value >= 0 ? 'up' : 'down' })
  }
  return crossings
}

export interface Interval {
  start: number
  end: number
}

/** The stretches between start and end during which `f` is zero or more. */
export const findIntervals = (f: (ms: number) => number, start: number, end: number): Interval[] =>
  intervalsBetween(findCrossings(f, start, end), f(start) >= 0, start, end)

/** The same, from crossings already found. */
export function intervalsBetween(crossings: Crossing[], startsAbove: boolean, start: number, end: number): Interval[] {
  const intervals: Interval[] = []
  let open: number | null = startsAbove ? start : null
  for (const crossing of crossings) {
    if (crossing.direction === 'up') open = crossing.ms
    else if (open !== null) {
      intervals.push({ start: open, end: crossing.ms })
      open = null
    }
  }
  if (open !== null) intervals.push({ start: open, end })
  return intervals
}
