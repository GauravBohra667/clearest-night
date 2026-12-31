/**
 * Local time for any place, using the time zone rules built into the browser.
 * Clock changes are handled by always converting through a real instant.
 */
import { DAY, MINUTE } from './time'

export interface LocalTime {
  year: number
  month: number
  day: number
  hour: number
  minute: number
  second: number
}

const formatters = new Map<string, Intl.DateTimeFormat>()

function formatter(zone: string): Intl.DateTimeFormat {
  let found = formatters.get(zone)
  if (!found) {
    found = new Intl.DateTimeFormat('en-GB', {
      timeZone: zone,
      calendar: 'gregory',
      numberingSystem: 'latn',
      hourCycle: 'h23',
      year: 'numeric', month: 'numeric', day: 'numeric',
      hour: 'numeric', minute: 'numeric', second: 'numeric',
    })
    formatters.set(zone, found)
  }
  return found
}

export function isValidZone(zone: string): boolean {
  try {
    formatter(zone)
    return true
  } catch {
    return false
  }
}

/** What the clock on the wall says at this instant. */
export function toLocal(ms: number, zone: string): LocalTime {
  const parts: Record<string, number> = {}
  for (const { type, value } of formatter(zone).formatToParts(ms)) {
    if (type !== 'literal') parts[type] = Number(value)
  }
  return {
    year: parts.year!, month: parts.month!, day: parts.day!,
    hour: parts.hour!, minute: parts.minute!, second: parts.second!,
  }
}

const asIfUtc = (t: LocalTime): number =>
  Date.UTC(t.year, t.month - 1, t.day, t.hour, t.minute, t.second)

/** Minutes ahead of UTC at this instant. */
export function zoneOffset(ms: number, zone: string): number {
  const whole = Math.floor(ms / 1000) * 1000
  return Math.round((asIfUtc(toLocal(whole, zone)) - whole) / MINUTE)
}

/**
 * The instant when local clocks show this time. If the clocks skip it, the
 * result is moved past the gap; if it happens twice, the first one is used.
 */
export function fromLocal(
  year: number, month: number, day: number, hour: number, minute: number, zone: string,
): number {
  const wall = Date.UTC(year, month - 1, day, hour, minute)
  const before = zoneOffset(wall - DAY, zone)
  const after = zoneOffset(wall + DAY, zone)
  const matches = [wall - before * MINUTE, wall - after * MINUTE]
    .filter((ms) => ms + zoneOffset(ms, zone) * MINUTE === wall)
    .sort((a, b) => a - b)
  return matches[0] ?? wall - before * MINUTE
}

export interface NightWindow {
  /** Local noon before the night, and the next local noon. */
  start: number
  end: number
  /** Local calendar date of the evening, as yyyy-mm-dd. */
  date: string
}

const isoDate = (ms: number) => new Date(ms).toISOString().slice(0, 10)

/**
 * The night a person means by "tonight", plus `offset` nights. It runs from
 * noon to noon, so 1am belongs to the evening before.
 */
export function nightWindow(ms: number, zone: string, offset = 0): NightWindow {
  const local = toLocal(ms, zone)
  const shift = offset - (local.hour < 12 ? 1 : 0)
  const evening = new Date(Date.UTC(local.year, local.month - 1, local.day + shift))
  const noon = (extraDays: number) => {
    const d = new Date(evening.getTime() + extraDays * DAY)
    return fromLocal(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), 12, 0, zone)
  }
  return { start: noon(0), end: noon(1), date: isoDate(evening.getTime()) }
}
