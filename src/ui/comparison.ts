/** Plain-English verdicts for comparing places. Pure, so they can be tested. */
import type { Compared, Ranking } from '../scoring/compare'
import { WORTH_GOING, type NightScore } from '../scoring/week'
import { FAINTEST_STAR, type SkyLevel } from '../sky/limits'

export interface PlaceNight {
  name: string
  night: NightScore | null
  sky: SkyLevel
  judged: Compared
}

/** Smaller differences than these aren't worth mentioning. */
const CLOUD_GAP = 10
const SCORE_GAP = 10

type Sign = -1 | 0 | 1
const sign = (difference: number, gap: number): Sign => (difference >= gap ? 1 : difference <= -gap ? -1 : 0)

/** How a place compares with the main one, such as "Darker, but cloudier". */
export function verdict(main: PlaceNight, other: PlaceNight): string {
  const there = other.night
  if (!there?.hasForecast) return 'No forecast for this night'
  const sky = sign(FAINTEST_STAR[other.sky] - FAINTEST_STAR[main.sky], 0.1)
  if (!there.best) {
    const problem = there.everDark ? 'cloudy all night' : 'never dark enough'
    return sky > 0 && there.everDark ? `Darker, but ${problem}` : problem.charAt(0).toUpperCase() + problem.slice(1)
  }
  if (!main.night?.hasForecast) return sky > 0 ? 'Darker' : sky < 0 ? 'Less dark' : 'Just as dark'

  let weather = main.night.best ? sign(main.night.best.cloud - there.best.cloud, CLOUD_GAP) : main.night.everDark ? 1 : 0
  let better = 'clearer'
  let worse = 'cloudier'
  if (weather === 0) {
    weather = sign(there.score - main.night.score, SCORE_GAP)
    better = 'better overall'
    worse = 'worse overall'
  }
  const word = weather > 0 ? better : worse
  if (sky === 0 && weather === 0) return 'Much the same'
  if (weather === 0) return sky > 0 ? 'Darker, with similar weather' : 'Less dark, with similar weather'
  if (sky === 0) return `${word.charAt(0).toUpperCase()}${word.slice(1)}, and just as dark`
  return `${sky > 0 ? 'Darker' : 'Less dark'}${sky === weather ? ' and' : ', but'} ${word}`
}

/** True if a bright Moon hides at least half of what a darker sky would add. */
export function moonHides(main: PlaceNight, other: PlaceNight): boolean {
  const promised = FAINTEST_STAR[other.sky] - FAINTEST_STAR[main.sky]
  if (promised <= 0 || main.judged.faintest === null || other.judged.faintest === null) return false
  return other.night!.best!.factors.moon < 0.9 && other.judged.faintest - main.judged.faintest < promised / 2
}

/** The one-line answer. `when` is "tonight" or "on Saturday night". The first place is the main one. */
export function comparisonAnswer(places: readonly PlaceNight[], { best, stay }: Ranking, when: string): string {
  const main = places[0]!
  const top = best === null ? null : places[best]!
  if (!top) return `There’s no forecast to compare ${when}.`
  if (!top.night!.best) return `None of these places has a clear, dark hour ${when}.`
  if (top.night!.score < WORTH_GOING) {
    return `None of these places looks good ${when}. ${top.name} is the least bad, scoring ${top.night!.score} out of 100.`
  }
  const moon = places.some((p) => moonHides(main, p)) ? ' Bright moonlight hides much of what a darker sky would add.' : ''
  if (top === main) return `${main.name} is the best choice ${when}.${moon}`
  if (stay) return `Stick with ${main.name} ${when}. ${top.name} is only slightly better.${moon}`
  const how = main.night?.hasForecast ? verdict(main, top) : null
  const compared = how ? ` Compared with ${main.name}, it’s ${how.charAt(0).toLowerCase()}${how.slice(1)}.` : ''
  return `${top.name} is the best choice ${when}.${compared}${moonHides(main, top) ? moon : ''}`
}
