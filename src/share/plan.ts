/** One night worth telling someone about, in words that still make sense later. */
import type { Place } from '../places/place'
import type { BestHours, NightScore } from '../scoring/week'
import { confidenceText, morningNote, reasonFor } from '../ui/answer'
import { clock, longDate, shortDate, weekday } from '../ui/format'
import { RATING_WORDS } from '../ui/ratings'

export interface Plan {
  place: Place
  /** The evening's date. */
  date: string
  start: number
  end: number
  /** "Saturday night, 20:00 to 01:00". Never "tonight", which goes out of date. */
  headline: string
  longDate: string
  detail: string
  score: number
  /** Cloud cover in those hours, 0 to 100. */
  cloud: number
  rating: string
  confidence: string
  /** "Forecast from 31 December, 18:05." */
  forecastFrom: string
}

/** Without a name of its own, a found location means nothing to anyone else. */
export const sharedName = ({ name }: Place): string => (name === 'My location' ? 'Shared location' : name)

export function planFor(entry: NightScore & { best: BestHours }, place: Place, fetchedAt: number): Plan {
  const { best, night, score, rating, confidence, nightsAhead } = entry
  const { zone } = place
  const updated = new Date(fetchedAt)
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: zone }).format(updated)
  return {
    place, date: night.date, start: best.start, end: best.end,
    headline: `${weekday(night.date)} night, ${clock(best.start, zone)} to ${clock(best.end, zone)}`,
    longDate: longDate(night.date),
    detail: `${reasonFor(best)}${morningNote(entry, zone)}`,
    score, cloud: best.cloud, rating: RATING_WORDS[rating],
    confidence: `${confidence.level.charAt(0).toUpperCase()}${confidence.level.slice(1)} confidence. ${confidenceText(confidence, nightsAhead, score >= 50)}`,
    forecastFrom: `Forecast from ${shortDate(day)}, ${clock(fetchedAt, zone)}.`,
  }
}

/** "stargazing-keswick-2027-01-02" */
export function fileName({ place, date }: Plan): string {
  const name = sharedName(place).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  return ['stargazing', name, date].filter(Boolean).join('-')
}
