/** Turning a night into plain English. Pure, so the wording can be tested. */
import { subtractIntervals, type Interval, type Night as FullNight } from '../engine'
import { clock, duration, longest, percent } from './format'

/** Planets aren't mentioned, so they aren't needed. */
type Night = Omit<FullNight, 'planets'>

export interface Summary {
  headline: string
  detail: string
}

/** Below this the Moon is a thin crescent and hardly brightens the sky. */
const FAINT_MOON = 0.05

export const moonFreeDark = (night: Night): Interval | null =>
  longest(subtractIntervals(night.sun.dark, night.moon.up))

function moonSentence(night: Night, zone: string): string {
  const { moon, sun } = night
  const lit = percent(moon.illuminated)
  if (moon.illuminated < FAINT_MOON) return 'The Moon is close to new, so it won’t brighten the sky.'
  const free = moonFreeDark(night)
  if (!free) return `The Moon is up the whole time and ${lit} lit, so only brighter stars will show well.`
  if (free.end - free.start >= sun.darkMs - 60_000) return 'The Moon stays out of the way for all of it.'
  const near = (a: number, b: number | undefined) => b !== undefined && Math.abs(a - b) < 60_000
  const main = longest(sun.dark)
  if (near(free.start, main?.start)) return `The Moon, ${lit} lit, rises at ${clock(free.end, zone)}, so the sky is darkest before then.`
  if (near(free.end, main?.end)) return `The Moon, ${lit} lit, sets at ${clock(free.start, zone)}, so the sky is darkest after that.`
  return `The Moon is ${lit} lit. The sky is darkest while it’s down, from ${clock(free.start, zone)} to ${clock(free.end, zone)}.`
}

export function summarise(night: Night, zone: string): Summary {
  const { sun, moon } = night
  const main = longest(sun.dark)
  if (main) {
    const allDay = main.end - main.start >= night.end - night.start
    return {
      headline: allDay
        ? 'Dark all day and all night'
        : `Fully dark from ${clock(main.start, zone)} to ${clock(main.end, zone)}`,
      detail: `${allDay ? '' : `That’s ${duration(main.end - main.start)} of proper darkness. `}${moonSentence(night, zone)}`,
    }
  }
  const at = clock(sun.darkestAt, zone)
  const moonNote =
    moon.illuminated >= FAINT_MOON && moon.state === 'up-all-night' ? ` The Moon is up too, ${percent(moon.illuminated)} lit.` : ''
  switch (sun.darkest) {
    case 'day':
      return {
        headline: 'The Sun doesn’t set',
        detail: 'It stays light all night at this time of year, so there are no stars to see.',
      }
    case 'civil':
      return {
        headline: 'It hardly gets dark',
        detail: `The sky is dimmest around ${at}, and only the very brightest planets and stars will show.${moonNote}`,
      }
    default:
      return {
        headline: 'It never gets fully dark',
        detail: `The sky is darkest around ${at}. Bright stars and planets will show, but faint ones and the Milky Way won’t.${moonNote}`,
      }
  }
}
