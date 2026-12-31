import { HOUR, MINUTE, toLocal, zoneOffset, type Interval } from '../engine'

/** Clock time at the place, such as 18:05, rounded to the nearest minute. */
export function clock(ms: number, zone: string): string {
  const { hour, minute } = toLocal(Math.round(ms / MINUTE) * MINUTE, zone)
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
}

export function duration(ms: number): string {
  const minutes = Math.round(ms / MINUTE)
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  if (hours === 0) return `${rest} min`
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`
}

export const percent = (fraction: number): string => `${Math.round(fraction * 100)}%`

/** "Thursday 31 December 2026" from a calendar date. */
export const longDate = (date: string): string =>
  new Intl.DateTimeFormat('en-GB', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
  }).format(Date.parse(date)).replace(',', '')

export const weekday = (date: string): string =>
  new Intl.DateTimeFormat('en-GB', { weekday: 'long', timeZone: 'UTC' }).format(Date.parse(date))

/** "2 January" */
export const shortDate = (date: string): string =>
  new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(Date.parse(date))

export function addDays(date: string, days: number): string {
  const d = new Date(date)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

export const longest = (intervals: Interval[]): Interval | null =>
  intervals.reduce<Interval | null>((a, b) => (!a || b.end - b.start > a.end - a.start ? b : a), null)

export function heightInWords(altitude: number): string {
  if (altitude >= 75) return 'almost overhead'
  if (altitude >= 45) return 'high'
  if (altitude >= 20) return 'partway up'
  return 'low'
}

export function brightnessInWords(magnitude: number): string {
  if (magnitude < -3) return 'Brilliant'
  if (magnitude < -1) return 'Very bright'
  if (magnitude < 1) return 'Bright'
  return 'Fairly bright'
}

/** Instants when the local clock shows a whole hour divisible by `every`. */
export function hourTicks(start: number, end: number, zone: string, every: number): number[] {
  const ticks: number[] = []
  let ms = Math.ceil(start / MINUTE) * MINUTE
  while (ms <= end) {
    const { hour, minute } = toLocal(ms, zone)
    if (minute === 0) {
      if (hour % every === 0) ticks.push(ms)
      ms += HOUR
    } else ms += (60 - minute) * MINUTE
  }
  return ticks
}

/** How the clocks change during an interval, in minutes. Zero almost always. */
export const clockChange = ({ start, end }: Interval, zone: string): number =>
  zoneOffset(end, zone) - zoneOffset(start, zone)
