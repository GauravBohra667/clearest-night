/** Putting sky and weather together: scores for each hour, night and week. */
import {
  HOUR, describeDarkness, moonHorizontal, moonPhase, sunAltitude, upcomingNight,
  type DarkNight, type Interval, type Observer,
} from '../engine'
import type { Forecast } from '../weather/types'
import { bestBlock, blockScore, type Block } from './block'
import { confidenceFor, type Confidence } from './confidence'
import { cloudFactor, combine, darknessFactor, factorsFor, type Conditions, type Factors } from './score'

export const NIGHTS = 7
/** At or above this a night is worth going out for. */
export const WORTH_GOING = 50
/**
 * Never recommend a night that fewer than this share of ensemble runs back,
 * however good the main forecast looks. It scores just below the line instead.
 */
const MIN_SUPPORT = 0.25

export type Rating = 'excellent' | 'good' | 'fair' | 'poor'
export function ratingFor(score: number): Rating {
  if (score >= 75) return 'excellent'
  if (score >= WORTH_GOING) return 'good'
  return score >= 30 ? 'fair' : 'poor'
}

export interface HourScore extends Interval {
  sunAltitude: number
  moonAltitude: number
  /** Null when there's no forecast for this hour. Cloud is the blended figure. */
  weather: { cloud: number; humidity: number; temperature: number; wind: number } | null
  factors: Factors | null
  score: number | null
  /** Already over, so not counted. */
  past: boolean
}

export interface BestHours extends Interval {
  hours: HourScore[]
  /** Averages across the block. */
  cloud: number
  humidity: number
  temperature: number
  wind: number
  factors: Factors
}

export interface NightScore {
  night: DarkNight
  nightsAhead: number
  hours: HourScore[]
  /** False if the forecast doesn't reach this night. */
  hasForecast: boolean
  /** 0 to 100. */
  score: number
  rating: Rating
  /** False if the Sun never gets low enough, whatever the weather. */
  everDark: boolean
  /** Null if no hour scores anything: it never gets dark, or it's overcast throughout. */
  best: BestHours | null
  confidence: Confidence
  /** Marked down because hardly any ensemble run backs the main forecast. */
  outvoted: boolean
}

/** Middle of the hour: the average of the values at each end. */
function during(values: ReadonlyArray<number | null>, index: number): number | null {
  const a = values[index]
  const b = values[index + 1]
  return a == null || b == null ? null : (a + b) / 2
}

/**
 * How much the average of the ensemble counts towards the cloud figure. The
 * main forecast is more detailed, but a single run gets less reliable each day,
 * and on its own it would tempt us with lucky-looking gaps. The shares are a
 * judgement based on that, not a fitted value.
 */
const ensembleShare = (nightsAhead: number) => Math.min(0.8, 0.3 + 0.1 * nightsAhead)

function ensembleCloud({ ensemble }: Forecast, start: number): number | null {
  if (!ensemble) return null
  const index = (start - ensemble.start) / HOUR
  const values = ensemble.members.map((m) => during(m, index)).filter((v) => v !== null)
  return values.length > 0 ? mean(values) : null
}

const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length

export function scoreHours(night: DarkNight, observer: Observer, forecast: Forecast, now: number, nightsAhead: number): HourScore[] {
  const { hourly } = forecast
  const hours: HourScore[] = []
  // Whole hours that touch the time between sunset and sunrise.
  const from = night.sun.belowHorizon[0]?.start ?? night.start
  const to = night.sun.belowHorizon.at(-1)?.end ?? night.end
  for (let start = Math.floor(from / HOUR) * HOUR; start < to; start += HOUR) {
    const middle = start + HOUR / 2
    const index = (start - hourly.start) / HOUR
    const single = during(hourly.cloud, index)
    const average = ensembleCloud(forecast, start)
    const share = ensembleShare(nightsAhead)
    const cloud = single === null || average === null ? single : single * (1 - share) + average * share
    const humidity = during(hourly.humidity, index)
    const temperature = during(hourly.temperature, index)
    const wind = during(hourly.wind, index)
    const sky = {
      sunAltitude: sunAltitude(middle, observer),
      moonAltitude: moonHorizontal(middle, observer).altitude,
    }
    const weather =
      cloud === null || humidity === null || temperature === null || wind === null
        ? null
        : { cloud, humidity, temperature, wind }
    const factors = weather && factorsFor({ ...weather, ...sky, moonLit: moonPhase(middle).illuminated } satisfies Conditions & { temperature: number })
    hours.push({
      start, end: start + HOUR, ...sky, weather, factors,
      score: factors && combine(factors),
      past: start + HOUR <= now,
    })
  }
  return hours
}

/**
 * Whether each ensemble run makes the night worth going out for. To back up a
 * good verdict a run must be good in the hours we recommend. To back up a poor
 * one it must have no good spell anywhere in the night.
 */
function memberVerdicts(hours: HourScore[], recommended: Block | null, forecast: Forecast): boolean[] | null {
  const { ensemble } = forecast
  if (!ensemble) return null
  const verdicts: boolean[] = []
  for (const member of ensemble.members) {
    const scores = hours.map(({ start, factors, past }) => {
      const cloud = during(member, (start - ensemble.start) / HOUR)
      return cloud === null || !factors || past ? null : combine({ ...factors, cloud: cloudFactor(cloud) })
    })
    if (scores.every((s) => s === null)) continue
    const block = recommended ?? bestBlock(scores)
    verdicts.push(block !== null && blockScore(scores, block) >= WORTH_GOING)
  }
  return verdicts
}

export function scoreNight(night: DarkNight, observer: Observer, forecast: Forecast, now: number, nightsAhead: number): NightScore {
  const hours = scoreHours(night, observer, forecast, now, nightsAhead)
  const usable = hours.map((h) => (h.past ? null : h.score))
  const block = bestBlock(usable)
  const hasForecast = usable.some((s) => s !== null)
  const everDark = hours.some((h) => !h.past && darknessFactor(h.sunAltitude) > 0)
  if (!block) {
    return {
      night, nightsAhead, hours, hasForecast, everDark, score: 0, rating: 'poor', best: null, outvoted: false,
      confidence: confidenceFor(nightsAhead, false, memberVerdicts(hours, null, forecast)),
    }
  }
  const unchecked = Math.round(blockScore(usable, block))
  const backing = unchecked >= WORTH_GOING ? memberVerdicts(hours, block, forecast) : null
  const outvoted = backing !== null && backing.length > 0 && backing.filter(Boolean).length < backing.length * MIN_SUPPORT
  const score = outvoted ? WORTH_GOING - 1 : unchecked
  const isGood = score >= WORTH_GOING
  const chosen = hours.slice(block.from, block.to)
  const average = (key: 'cloud' | 'humidity' | 'temperature' | 'wind') => mean(chosen.map((h) => h.weather![key]))
  const factor = (key: keyof Factors) => mean(chosen.map((h) => h.factors![key]))
  return {
    night, nightsAhead, hours, hasForecast, everDark, score, outvoted,
    rating: ratingFor(score),
    best: {
      // Tonight's block may already have started.
      start: Math.max(chosen[0]!.start, Math.min(now, chosen[0]!.end)),
      end: chosen.at(-1)!.end,
      hours: chosen,
      cloud: average('cloud'), humidity: average('humidity'), temperature: average('temperature'), wind: average('wind'),
      factors: {
        cloud: factor('cloud'), darkness: factor('darkness'), moon: factor('moon'),
        humidity: factor('humidity'), wind: factor('wind'),
      },
    },
    confidence: confidenceFor(nightsAhead, isGood, isGood ? backing : memberVerdicts(hours, null, forecast)),
  }
}

/** The coming seven nights at a place. Doesn't depend on the weather. */
export function comingNights(now: number, observer: Observer, zone: string): DarkNight[] {
  const first = upcomingNight(now, observer, zone)
  const anchor = (first.start + first.end) / 2
  return [first, ...Array.from({ length: NIGHTS - 1 }, (_, i) => describeDarkness(anchor, observer, zone, i + 1))]
}

export interface Week {
  /** In date order. */
  nights: NightScore[]
  /** Best first. Ties go to the more certain night, then the sooner one. */
  ranked: NightScore[]
  best: NightScore | null
  worthGoing: boolean
  /** A night nearly as good as the best, but more certain. */
  saferBet: NightScore | null
}

const CLOSE_ENOUGH = 10

export function scoreWeek(nights: DarkNight[], observer: Observer, forecast: Forecast, now: number): Week {
  const scored = nights.map((night, i) => scoreNight(night, observer, forecast, now, i))
  const ranked = [...scored].sort(
    (a, b) =>
      Number(b.hasForecast) - Number(a.hasForecast) || b.score - a.score ||
      b.confidence.value - a.confidence.value || a.nightsAhead - b.nightsAhead,
  )
  const top = ranked[0]
  const best = top?.best ? top : null
  const worthGoing = best !== null && best.score >= WORTH_GOING
  const saferBet = worthGoing
    ? ranked.find(
        (n) =>
          n !== best && n.score >= WORTH_GOING && n.score >= best.score - CLOSE_ENOUGH &&
          n.confidence.level !== best.confidence.level && n.confidence.value > best.confidence.value,
      ) ?? null
    : null
  return { nights: scored, ranked, best, worthGoing, saferBet }
}
