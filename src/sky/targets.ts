/** What's worth looking at from here on this night, and when. */
import {
  MINUTE, apparentAltitude, compassPoint, moonHorizontal, moonPhase, planetPosition, precess, sunAltitude, toHorizontal,
  type CompassPoint, type Equatorial, type Horizontal, type Interval, type Night, type Observer, type PlanetName,
} from '../engine'
import { acos, separation } from '../engine/angles'
import { DOUBLES, MOON_NOTE, OBJECTS, OUTER_PLANETS, PATTERNS, PLANET_NOTES, type Entry, type Gear } from './catalogue'
import type { DeepSkyObject, ObjectKind, SkyData } from './data'
import { nearestGuide, whereToLook } from './guide'
import { faintestAt, type MoonInSky, type SkyLevel } from './limits'

export const GEAR: readonly Gear[] = ['eyes', 'binoculars', 'telescope']

/**
 * Extra magnitudes each kind of equipment reveals: roughly 5 log10 of its width
 * over a 7 mm pupil, less a little for shaking hands and glass. Based on 50 mm
 * binoculars and a small telescope of about 110 mm.
 */
const GAIN: Record<Gear, number> = { eyes: 0, binoculars: 3.5, telescope: 5.5 }

/** Fuzzy things must be this much brighter than the faintest star to stand out. */
const SOFTNESS: Record<ObjectKind, number> = { cluster: 1, globular: 1.5, nebula: 1.5, planetary: 1.2, remnant: 2, galaxy: 2 }
const softness = ({ kind, size }: DeepSkyObject) => SOFTNESS[kind] + Math.min(0.5, Math.max(0, Math.log10(size / 10)))

const STEP = 10 * MINUTE
const MIN_ALTITUDE = 20

/** The Sun and Moon at one moment: worked out once, used for every target. */
export interface Moment {
  ms: number
  sunAltitude: number
  moon: MoonInSky
}

/** Every ten minutes from the end of civil twilight to its return. */
export function nightMoments(night: Night, observer: Observer): Moment[] {
  const phaseAngle = acos(2 * moonPhase(night.sun.darkestAt).illuminated - 1)
  return night.sun.belowCivil.flatMap(({ start, end }) => {
    const moments: Moment[] = []
    for (let ms = Math.ceil(start / STEP) * STEP; ms <= end; ms += STEP) {
      const { altitude, azimuth } = moonHorizontal(ms, observer)
      moments.push({ ms, sunAltitude: sunAltitude(ms, observer), moon: { altitude, azimuth, phaseAngle } })
    }
    return moments
  })
}

export interface Target {
  id: string
  name: string
  gear: Gear
  /** Lower comes first. The Moon is 0. */
  rank: number
  window: Interval
  best: Horizontal & { ms: number; direction: CompassPoint }
  /** How to find it. */
  find: string
  see: string
  /** Position for the year 2000, or null for things that move. */
  fixed: Equatorial | null
}

interface Candidate extends Entry {
  id: string
  at: (ms: number) => Equatorial
  fixed: Equatorial | null
  /** Magnitude the faintest star must reach. */
  needs: number
  minAltitude: number
  /** The Sun must be at least this far down. */
  sunLimit: number
  /** Not found by hopping from a star: it's made of bright stars itself. */
  obvious: boolean
  /** The star it is, so directions don't start from itself. */
  self?: string
}

function middleOf(points: Equatorial[]): Equatorial {
  const rad = Math.PI / 180
  const sum = points.reduce(
    ([x, y, z], { ra, dec }) => [
      x + Math.cos(dec * rad) * Math.cos(ra * rad), y + Math.cos(dec * rad) * Math.sin(ra * rad), z + Math.sin(dec * rad),
    ] as [number, number, number],
    [0, 0, 0] as [number, number, number],
  )
  return { ra: (Math.atan2(sum[1], sum[0]) / rad + 360) % 360, dec: Math.atan2(sum[2], Math.hypot(sum[0], sum[1])) / rad }
}

function candidates({ stars, objects }: SkyData, ms: number): Candidate[] {
  const byName = new Map(stars.filter((s) => s.name).map((s) => [s.name, s]))
  const star = (name: string) => {
    const found = byName.get(name)
    if (!found) throw new Error(`${name} isn't in the star list`)
    return found
  }
  // Precession over one night is far too small to matter.
  const still = (fixed: Equatorial) => {
    const now = precess(fixed, ms)
    return { fixed, at: () => now }
  }
  return [
    ...PATTERNS.map((p) => {
      const members = p.stars.map(star)
      return {
        ...p, ...still(middleOf(members)), needs: Math.max(...members.map((s) => s.magnitude)) + 0.3,
        minAltitude: 15, sunLimit: -9, obvious: true,
      }
    }),
    ...DOUBLES.map((d) => ({ ...d, ...still(star(d.star)), needs: star(d.star).magnitude, minAltitude: MIN_ALTITUDE, sunLimit: -9, obvious: false, self: d.star })),
    ...OUTER_PLANETS.map((p) => ({
      ...p, id: p.planet.toLowerCase(), at: (t: number) => planetPosition(p.planet, t), fixed: null,
      needs: planetPosition(p.planet, ms).magnitude + 0.7, minAltitude: MIN_ALTITUDE, sunLimit: -15, obvious: false,
    })),
    ...objects.flatMap((o) => {
      const entry = OBJECTS[o.id]
      if (!entry) return []
      return [{
        ...entry, id: o.id, ...still(o), needs: o.magnitude + softness(o) + (entry.faint ?? 0),
        minAltitude: MIN_ALTITUDE, sunLimit: o.kind === 'cluster' ? -12 : -15, obvious: false,
      }]
    }),
  ]
}

const within = (moments: Moment[], range: Interval) => moments.filter(({ ms }) => ms >= range.start && ms <= range.end)

/** The longest unbroken run of moments that pass. */
function longestRun<T extends { ms: number }>(moments: T[]): T[] {
  let best: T[] = []
  let run: T[] = []
  for (const moment of moments) {
    const last = run.at(-1)
    run = last && moment.ms - last.ms <= STEP ? [...run, moment] : [moment]
    if (run.length > best.length) best = run
  }
  return best
}

const describe = (ms: number, { altitude, azimuth }: Horizontal) => ({
  ms, azimuth, altitude: apparentAltitude(altitude), direction: compassPoint(azimuth),
})

function findable(c: Candidate, moments: Moment[], sky: SkyLevel, data: SkyData, observer: Observer): Target | null {
  const first = GEAR.indexOf(c.from ?? 'eyes')
  const seen = moments.flatMap((moment) => {
    if (moment.sunAltitude > c.sunLimit) return []
    const place = toHorizontal(c.at(moment.ms), observer, moment.ms)
    if (place.altitude < c.minAltitude) return []
    const apart = separation(place.azimuth, place.altitude, moment.moon.azimuth, moment.moon.altitude)
    return [{ ms: moment.ms, place, margin: faintestAt(sky, moment.sunAltitude, moment.moon, place.altitude, apart) - c.needs }]
  })
  // Use the simplest equipment that works.
  for (const gear of GEAR.slice(first)) {
    const run = longestRun(seen.filter(({ margin }) => margin + GAIN[gear] >= 0))
    if (run.length < 2) continue
    const top = run.reduce((a, b) => (b.margin > a.margin + 1e-9 ? b : a))
    const hop = c.obvious ? null : nearestGuide(describe(top.ms, top.place), data.stars, observer, top.ms, c.self)
    const best = describe(top.ms, top.place)
    return {
      id: c.id, name: c.name, gear, rank: c.rank, see: c.see, fixed: c.fixed, best,
      window: { start: run[0]!.ms, end: run.at(-1)!.ms },
      find: `${whereToLook(best)}.${hop ? ` It’s ${hop}.` : ''}`,
    }
  }
  return null
}

const overlap = (a: Interval, b: Interval): Interval | null => {
  const start = Math.max(a.start, b.start)
  const end = Math.min(a.end, b.end)
  return end - start >= 2 * STEP ? { start, end } : null
}

/** Things that move are followed directly, using the night's own figures. */
function moversIn(night: Night, range: Interval, moments: Moment[], data: SkyData, observer: Observer): Target[] {
  const highest = (window: Interval, at: (ms: number) => Horizontal) => {
    const inside = [window.start, ...within(moments, window).map((m) => m.ms), window.end]
    return inside.map((ms) => describe(ms, at(ms))).reduce((a, b) => (b.altitude > a.altitude ? b : a))
  }
  const targets: Target[] = []
  const dark = night.sun.belowCivil.reduce<Interval | null>((a, b) => (!a || b.end - b.start > a.end - a.start ? b : a), null)
  if (dark && night.moon.illuminated > 0.03) {
    const at = (ms: number) => moonHorizontal(ms, observer)
    const up = longestRun(within(moments, range).filter(({ moon }) => moon.altitude >= 10))
    if (up.length >= 2) {
      const window = { start: up[0]!.ms, end: up.at(-1)!.ms }
      const best = highest(window, at)
      targets.push({ id: 'moon', name: 'The Moon', gear: 'eyes', rank: 0, window, best, find: `${whereToLook(best)}.`, see: MOON_NOTE, fixed: null })
    }
  }
  for (const planet of night.planets) {
    const window = planet.window && overlap(planet.window, range)
    if (!window) continue
    const best = highest(window, (ms) => toHorizontal(planetPosition(planet.name, ms), observer, ms))
    const hop = planet.magnitude < -1.5 ? null : nearestGuide(best, data.stars, observer, best.ms)
    targets.push({
      id: planet.name.toLowerCase(), name: planet.name, gear: 'eyes', rank: 1, window, best, fixed: null,
      find: `${whereToLook(best)}.${hop ? ` It’s ${hop}.` : ''}`,
      see: PLANET_NOTES[planet.name as keyof typeof PLANET_NOTES],
    })
  }
  return targets
}

/** Everything worth trying during `range`, the best first. */
export function targetsFor(night: Night, range: Interval, moments: Moment[], sky: SkyLevel, data: SkyData, observer: Observer): Target[] {
  const inRange = within(moments, range)
  const fixed = candidates(data, night.sun.darkestAt).flatMap((c) => findable(c, inRange, sky, data, observer) ?? [])
  return [...moversIn(night, range, moments, data, observer), ...fixed].sort(
    (a, b) => a.rank - b.rank || b.best.altitude - a.best.altitude,
  )
}

/** Where a target is at any moment. */
export function whereIs({ id, name, fixed }: Target, ms: number, observer: Observer): Horizontal {
  if (id === 'moon') return moonHorizontal(ms, observer)
  return toHorizontal(fixed ? precess(fixed, ms) : planetPosition(name as PlanetName, ms), observer, ms)
}
