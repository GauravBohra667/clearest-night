/** Everything about one night at one place, before any weather is considered. */
import { apparentAltitude, compassPoint, type CompassPoint, type Observer } from './coordinates'
import { findCrossings, findIntervals, findPeak, intervalsBetween, type Interval } from './events'
import { moonHorizontal, moonPhase, type MoonPhase } from './moon'
import { planetHorizontal, planetPosition, type PlanetName } from './planets'
import { sunAltitude } from './sun'
import { nightWindow, type NightWindow } from './timezone'

/**
 * Height of the Sun's centre at each stage. Sunset allows for the Sun's half
 * width (16') and for the air lifting it (34').
 */
export const SUN_LIMITS = {
  sunset: -50 / 60,
  civil: -6,
  nautical: -12,
  astronomical: -18,
} as const

/** Refraction at the horizon, degrees: the standard value used in almanacs. */
const HORIZON_REFRACTION = 34 / 60

export type Darkness = 'day' | 'civil' | 'nautical' | 'astronomical' | 'dark'

export function darknessAt(sunAltitudeDegrees: number): Darkness {
  if (sunAltitudeDegrees >= SUN_LIMITS.sunset) return 'day'
  if (sunAltitudeDegrees >= SUN_LIMITS.civil) return 'civil'
  if (sunAltitudeDegrees >= SUN_LIMITS.nautical) return 'nautical'
  if (sunAltitudeDegrees >= SUN_LIMITS.astronomical) return 'astronomical'
  return 'dark'
}

export interface SunNight {
  /** Null when it doesn't happen during this night. */
  sunset: number | null
  sunrise: number | null
  /** Stretches when the Sun is below each limit. Empty if it never gets there. */
  belowHorizon: Interval[]
  belowCivil: Interval[]
  belowNautical: Interval[]
  dark: Interval[]
  darkMs: number
  /** The darkest stage reached at any point in the night. */
  darkest: Darkness
  /** Moment the Sun is lowest. */
  darkestAt: number
}

export interface MoonNight extends MoonPhase {
  rises: number[]
  sets: number[]
  up: Interval[]
  state: 'up-all-night' | 'down-all-night' | 'rises-or-sets'
}

export interface PlanetNight {
  name: PlanetName
  visible: boolean
  magnitude: number
  /** When it's high enough in a dark enough sky. Null if never. */
  window: Interval | null
  /** Its best moment in that window. */
  best: { ms: number; altitude: number; azimuth: number; direction: CompassPoint } | null
}

/** A night with only its darkness worked out: quick, for looking at many nights. */
export interface DarkNight extends NightWindow {
  sun: SunNight
}

export interface Night extends DarkNight {
  moon: MoonNight
  planets: PlanetNight[]
}

const totalLength = (intervals: Interval[]) =>
  intervals.reduce((sum, { start, end }) => sum + end - start, 0)

export function sunNight({ start, end }: NightWindow, observer: Observer): SunNight {
  const below = (limit: number) => findIntervals((ms) => limit - sunAltitude(ms, observer), start, end)
  // Upwards here means the Sun has gone below the line for sunset.
  const beneath = (ms: number) => SUN_LIMITS.sunset - sunAltitude(ms, observer)
  const crossings = findCrossings(beneath, start, end)

  // The Sun has one low point between two noons, but clock time and Sun time
  // can differ by hours, so scan before refining.
  const step = (end - start) / 48
  let lowest = start
  for (let i = 1; i <= 48; i++) {
    if (sunAltitude(start + i * step, observer) < sunAltitude(lowest, observer)) lowest = start + i * step
  }
  const darkestAt = findPeak(
    (ms) => -sunAltitude(ms, observer),
    Math.max(start, lowest - step),
    Math.min(end, lowest + step),
  )
  const dark = below(SUN_LIMITS.astronomical)
  return {
    sunset: crossings.find((c) => c.direction === 'up')?.ms ?? null,
    sunrise: crossings.findLast((c) => c.direction === 'down')?.ms ?? null,
    belowHorizon: intervalsBetween(crossings, beneath(start) >= 0, start, end),
    belowCivil: below(SUN_LIMITS.civil),
    belowNautical: below(SUN_LIMITS.nautical),
    dark,
    darkMs: totalLength(dark),
    darkest: darknessAt(sunAltitude(darkestAt, observer)),
    darkestAt,
  }
}

/** Height of the Moon's top edge above the horizon as seen, zero at moonrise. */
export function moonEdgeAltitude(ms: number, observer: Observer): number {
  const { altitude, semidiameter } = moonHorizontal(ms, observer)
  return altitude + semidiameter + HORIZON_REFRACTION
}

export function moonNight(window: NightWindow, observer: Observer, sun: SunNight): MoonNight {
  const edge = (ms: number) => moonEdgeAltitude(ms, observer)
  const crossings = findCrossings(edge, window.start, window.end)
  const up = intervalsBetween(crossings, edge(window.start) >= 0, window.start, window.end)
  // Describe the Moon for the hours people are outside, not the afternoon.
  const night = sun.belowHorizon[0] ?? window
  const from = night.start
  const to = sun.belowHorizon.at(-1)?.end ?? window.end
  const changes = crossings.some((c) => c.ms > from && c.ms < to)
  return {
    ...moonPhase(sun.darkestAt),
    rises: crossings.filter((c) => c.direction === 'up').map((c) => c.ms),
    sets: crossings.filter((c) => c.direction === 'down').map((c) => c.ms),
    up,
    state: changes ? 'rises-or-sets' : edge((from + to) / 2) >= 0 ? 'up-all-night' : 'down-all-night',
  }
}

export const NAKED_EYE_PLANETS: readonly PlanetName[] = ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn']

/** Below this height, haze, hills and houses usually win. */
const MIN_ALTITUDE = 10
/** Mercury and Venus stay near the Sun, so accept a lower view of them. */
const MIN_ALTITUDE_INNER = 5

/** Fainter planets need a darker sky. A rule of thumb, not a precise limit. */
function sunLimitFor(magnitude: number): number {
  if (magnitude < -1.5) return SUN_LIMITS.civil
  if (magnitude < 0.5) return -8
  return -10
}

export function planetNight(name: PlanetName, { start, end }: NightWindow, observer: Observer): PlanetNight {
  const { magnitude } = planetPosition(name, (start + end) / 2)
  const minAltitude = name === 'Mercury' || name === 'Venus' ? MIN_ALTITUDE_INNER : MIN_ALTITUDE
  const sunLimit = sunLimitFor(magnitude)
  const altitude = (ms: number) => apparentAltitude(planetHorizontal(name, ms, observer).altitude)
  const margin = (ms: number) =>
    Math.min(altitude(ms) - minAltitude, sunLimit - sunAltitude(ms, observer))
  // A planet can qualify at dusk and again before dawn. Describe the longer spell.
  const window = findIntervals(margin, start, end).reduce<Interval | null>(
    (best, next) => (!best || next.end - next.start > best.end - best.start ? next : best),
    null,
  )
  if (!window) return { name, magnitude, visible: false, window: null, best: null }

  const middle = findPeak(altitude, window.start, window.end)
  const ms = [window.start, middle, window.end].reduce((a, b) => (altitude(b) > altitude(a) ? b : a))
  const { azimuth } = planetHorizontal(name, ms, observer)
  return {
    name, magnitude, visible: true, window,
    best: { ms, altitude: altitude(ms), azimuth, direction: compassPoint(azimuth) },
  }
}

/** Describe the night containing `ms` (or `offset` nights later) at a place. */
export const describeNight = (ms: number, observer: Observer, zone: string, offset = 0): Night =>
  completeNight(describeDarkness(ms, observer, zone, offset), observer)

export function describeDarkness(ms: number, observer: Observer, zone: string, offset = 0): DarkNight {
  const window = nightWindow(ms, zone, offset)
  return { ...window, sun: sunNight(window, observer) }
}

/** Add the Moon and planets. */
export const completeNight = (night: DarkNight, observer: Observer): Night => ({
  ...night,
  moon: moonNight(night, observer, night.sun),
  planets: NAKED_EYE_PLANETS.map((name) => planetNight(name, night, observer)),
})

/**
 * The night to show someone opening the app now: tonight, or the coming night
 * once this morning's sunrise has passed.
 */
export function upcomingNight(ms: number, observer: Observer, zone: string): DarkNight {
  const night = describeDarkness(ms, observer, zone)
  return night.sun.sunrise !== null && ms > night.sun.sunrise
    ? describeDarkness(ms, observer, zone, 1)
    : night
}

/** Parts of `from` that are not covered by any interval in `remove`. */
export function subtractIntervals(from: Interval[], remove: Interval[]): Interval[] {
  return remove.reduce<Interval[]>(
    (left, gap) =>
      left.flatMap(({ start, end }) => {
        if (gap.end <= start || gap.start >= end) return [{ start, end }]
        return [
          { start, end: Math.max(start, gap.start) },
          { start: Math.min(end, gap.end), end },
        ].filter((piece) => piece.end > piece.start)
      }),
    from,
  )
}
