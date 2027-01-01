/** The one clear answer, in plain English. Pure, so the wording can be tested. */
import { DAY, HOUR, MINUTE, toLocal } from '../engine'
import type { Confidence } from '../scoring/confidence'
import type { Factors } from '../scoring/score'
import type { BestHours, NightScore, Week } from '../scoring/week'
import { clock, weekday } from './format'
import { temperature } from './units'

export interface Answer {
  headline: string
  detail: string
}

/** What to say instead of hours when no hour scores anything. */
export const noHoursText = ({ hasForecast, everDark }: NightScore): string =>
  !hasForecast ? 'No forecast saved' : everDark ? 'Cloudy all night' : 'Never dark enough'

export const dayName = ({ nightsAhead, night }: NightScore): string =>
  nightsAhead === 0 ? 'Tonight' : `${weekday(night.date)} night`

/** "21:00 to 02:00", or "now until 02:00" once it has begun. */
export function hoursText({ start, end }: BestHours, zone: string, now: number): string {
  return start <= now ? `now until ${clock(end, zone)}` : `${clock(start, zone)} to ${clock(end, zone)}`
}

/** Someone reading "Saturday night, 02:00" could turn up a day late. */
export function morningNote({ night, best }: NightScore, zone: string): string {
  if (!best) return ''
  const { year, month, day } = toLocal(best.start, zone)
  const date = new Date(Date.UTC(year, month - 1, day)).toISOString().slice(0, 10)
  return date === night.date ? '' : ` That’s early on ${weekday(date)} morning.`
}

export type CloudLevel = 'clear' | 'some' | 'cloudy'
/** The pictures on the hourly chart. They change at the same figures as the words below. */
export const CLOUD_LEVELS: ReadonlyArray<{ level: CloudLevel; words: string }> = [
  { level: 'clear', words: 'Mostly clear' },
  { level: 'some', words: 'Some cloud' },
  { level: 'cloudy', words: 'Mostly cloudy' },
]
export const cloudLevel = (percent: number): CloudLevel => (percent < 25 ? 'clear' : percent < 50 ? 'some' : 'cloudy')

export function cloudWords(percent: number): string {
  if (percent < 10) return 'clear skies'
  if (percent < 25) return 'mostly clear skies'
  if (percent < 50) return 'some cloud'
  if (percent < 80) return 'a lot of cloud'
  return 'thick cloud'
}

function darkWords(factor: number): string {
  if (factor >= 0.97) return 'fully dark'
  if (factor >= 0.6) return 'nearly fully dark'
  return 'never properly dark'
}

function moonWords(factor: number): string {
  if (factor >= 0.97) return 'no moonlight'
  if (factor >= 0.8) return 'a little moonlight'
  return 'bright moonlight'
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

export function reasonFor(best: BestHours): string {
  const { factors, cloud } = best
  const sentences = [
    `${capital(cloudWords(cloud))} (${Math.round(cloud)}% cover), ${darkWords(factors.darkness)}, ${moonWords(factors.moon)}.`,
  ]
  if (factors.humidity < 0.93) sentences.push('The air is damp, so expect haze or dew.')
  if (factors.wind < 0.85) sentences.push('It’ll be windy.')
  sentences.push(`Around ${temperature(best.temperature)}.`)
  return sentences.join(' ')
}

const PROBLEM: Record<keyof Factors, string> = {
  cloud: 'Cloud is the main problem',
  darkness: 'The main problem is that it doesn’t get properly dark',
  moon: 'Bright moonlight is the main problem',
  humidity: 'Damp, hazy air is the main problem',
  wind: 'Strong wind is the main problem',
}

export const OUTVOTED = 'The main forecast shows a clearer spell, but hardly any of the other forecast runs agree'

export function mainProblem({ factors }: BestHours): string {
  const worst = (Object.keys(PROBLEM) as Array<keyof Factors>).reduce((a, b) => (factors[b] < factors[a] ? b : a))
  return PROBLEM[worst]
}

export function answerFor({ best, worthGoing, saferBet, nights }: Week, zone: string, now: number): Answer {
  if (!best?.best) {
    if (nights.some((n) => n.hasForecast && n.everDark)) {
      return {
        headline: 'No good nights this week',
        detail: 'Thick cloud is forecast for every dark hour. Check back in a day or two, as forecasts change.',
      }
    }
    return {
      headline: 'Too light for stargazing',
      detail: 'The Sun doesn’t get far enough below the horizon on any night this week, whatever the weather does.',
    }
  }
  const when = `${dayName(best)}, ${hoursText(best.best, zone, now)}`
  const covered = nights.filter((n) => n.hasForecast).length
  const gap = covered < nights.length ? ` This saved forecast only covers ${covered} of the next ${nights.length} nights.` : ''
  if (!worthGoing) {
    return {
      headline: 'No good nights this week',
      detail: `${best.outvoted ? OUTVOTED : mainProblem(best.best)}. The least bad is ${when.replace('Tonight', 'tonight')}, scoring ${best.score} out of 100.${morningNote(best, zone)}${gap}`,
    }
  }
  const safer = saferBet
    ? ` ${dayName(saferBet)} is nearly as good (${saferBet.score}) and more certain.`
    : ''
  return { headline: when, detail: `${reasonFor(best.best)}${morningNote(best, zone)}${safer}${gap}` }
}

export function confidenceText(confidence: Confidence, nightsAhead: number, isGood: boolean): string {
  const { agreeing, runs } = confidence
  const parts = [
    agreeing === null
      ? 'We couldn’t compare forecast runs, so this only reflects how far ahead it is.'
      : `${agreeing} of ${runs} forecast runs ${isGood ? 'agree' : 'also show no good spell'}.`,
  ]
  if (isGood && agreeing !== null && runs !== null && agreeing * 2 < runs) {
    parts.push('Most runs are cloudier, so treat this as a chance rather than a plan.')
  }
  if (nightsAhead >= 3) parts.push('Cloud forecasts this far ahead often change, so check again nearer the time.')
  return parts.join(' ')
}

export function ago(ms: number): string {
  const plural = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'} ago`
  if (ms < 2 * MINUTE) return 'just now'
  if (ms < HOUR) return plural(Math.floor(ms / MINUTE), 'minute')
  if (ms < DAY) return plural(Math.floor(ms / HOUR), 'hour')
  return plural(Math.floor(ms / DAY), 'day')
}
