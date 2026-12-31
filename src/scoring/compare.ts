/**
 * Comparing places on the same night.
 *
 * The weather score says how good the night is, but not how dark the place is.
 * To weigh one against the other we work out the faintest star you could see
 * overhead in each place's best hours, from the sky you chose, the Moon and
 * twilight. Under a bright Moon a dark place gains little, and this shows it.
 */
import { moonHorizontal, moonPhase, sunAltitude, type Observer } from '../engine'
import { acos } from '../engine/angles'
import { FAINTEST_STAR, faintestAt, type SkyLevel } from '../sky/limits'
import { WORTH_GOING, type NightScore } from './week'

/**
 * Weather points that one magnitude of darker sky is worth. From a town to
 * the countryside is 1.5 magnitudes, so 30 points without a Moon. A judgement.
 */
export const POINTS_PER_MAGNITUDE = 20
/** Closer than this, the difference isn't worth travelling for. */
export const CLOSE = 8

export interface Candidate {
  observer: Observer
  /** Null while loading or without a forecast. */
  night: NightScore | null
  sky: SkyLevel
}

export interface Compared {
  /** Faintest star overhead in the best hours. Null if there are none. */
  faintest: number | null
  /**
   * Weather score, plus darkness points if it's worth going at all: a dark sky
   * is no use under cloud. Null if it can't be judged.
   */
  total: number | null
  worthGoing: boolean
}

export function faintestOverhead(night: NightScore, observer: Observer, sky: SkyLevel): number | null {
  if (!night.best) return null
  const limits = night.best.hours.map(({ start, end }) => {
    const ms = (start + end) / 2
    const moon = moonHorizontal(ms, observer)
    const phaseAngle = acos(2 * moonPhase(ms).illuminated - 1)
    return faintestAt(sky, sunAltitude(ms, observer), { ...moon, phaseAngle }, 90, 90 - moon.altitude)
  })
  return limits.reduce((a, b) => a + b, 0) / limits.length
}

export function judge({ observer, night, sky }: Candidate): Compared {
  if (!night?.hasForecast) return { faintest: null, total: null, worthGoing: false }
  const faintest = faintestOverhead(night, observer, sky)
  const worthGoing = night.score >= WORTH_GOING
  return {
    faintest,
    total: faintest === null || !worthGoing ? night.score : night.score + POINTS_PER_MAGNITUDE * (faintest - FAINTEST_STAR.city),
    worthGoing,
  }
}

/** Positive if `a` is the better choice. Weather worth going out in always comes first. */
export const compare = (a: Compared, b: Compared): number =>
  Number(a.worthGoing) - Number(b.worthGoing) || (a.total ?? -Infinity) - (b.total ?? -Infinity)

export interface Ranking {
  judged: Compared[]
  /** Index of the best place, or null if none can be judged. */
  best: number | null
  /** The first place is the best, or so close that going elsewhere gains little. */
  stay: boolean
}

/**
 * A place and night clearly better than `now`, the choice already on offer.
 * Null if there's nothing worth waiting or changing plans for.
 */
export function betterElsewhen(
  now: Compared | null, places: ReadonlyArray<{ observer: Observer; sky: SkyLevel; nights: readonly NightScore[] }>,
): { place: number; night: NightScore } | null {
  let found: { place: number; night: NightScore } | null = null
  let top = now
  places.forEach(({ observer, sky, nights }, place) => {
    for (const night of nights) {
      const judged = judge({ observer, night, sky })
      if (!judged.worthGoing || (top && compare(judged, top) <= 0)) continue
      // It must beat what's on offer by a clear margin, but only edge ahead of other finds.
      if (now?.worthGoing && judged.total! - (now.total ?? 0) < CLOSE) continue
      top = judged
      found = { place, night }
    }
  })
  return found
}

/** The first candidate is the main place, and wins ties. */
export function rankPlaces(candidates: readonly Candidate[]): Ranking {
  const judged = candidates.map(judge)
  let best: number | null = null
  judged.forEach((j, i) => {
    if (j.total !== null && (best === null || compare(j, judged[best]!) > 0)) best = i
  })
  if (best === null) return { judged, best, stay: false }
  const main = judged[0]!
  const top = judged[best]!
  const stay = best === 0 || (main.total !== null && main.worthGoing === top.worthGoing && top.total! - main.total < CLOSE)
  return { judged, best, stay }
}
