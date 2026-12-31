import { describe, expect, it } from 'vitest'
import { MOST_PLACES, tidy } from '../../src/places/compared'
import { DARK_PLACES, darkPlacesFrom, distanceKm, isDarkPlace } from '../../src/places/darkSky'
import { roundCoordinate, placeKey, type Place } from '../../src/places/place'
import { CLOSE, betterElsewhen, faintestOverhead, judge, rankPlaces, type Candidate } from '../../src/scoring/compare'
import { comingNights, scoreWeek, type NightScore } from '../../src/scoring/week'
import type { SkyLevel } from '../../src/sky/limits'
import { comparisonAnswer, moonHides, verdict, type PlaceNight } from '../../src/ui/comparison'
import { distance } from '../../src/ui/units'
import { place } from '../engine/helpers'
import { forecast } from './helpers'

/** New Moon is on 7 January 2027 and full Moon on 22 January. */
const DARK_WEEK = Date.parse('2027-01-06T15:00Z')
const MOONLIT = Date.parse('2027-01-21T15:00Z')
const KESWICK = place('Keswick')

const tonight = (cloud: number, now = DARK_WEEK, where = KESWICK): NightScore =>
  scoreWeek(comingNights(now, where, where.zone), where, forecast(now, () => cloud), now).nights[0]!

type Entry = [name: string, cloud: number | null, sky: SkyLevel]
function compare(entries: Entry[], now = DARK_WEEK) {
  const candidates: Candidate[] = entries.map(([, cloud, sky]) => ({ observer: KESWICK, sky, night: cloud === null ? null : tonight(cloud, now) }))
  const ranking = rankPlaces(candidates)
  const places: PlaceNight[] = entries.map(([name, , sky], i) => ({ name, sky, night: candidates[i]!.night, judged: ranking.judged[i]! }))
  return { ranking, places, answer: comparisonAnswer(places, ranking, 'tonight'), verdicts: places.slice(1).map((p) => verdict(places[0]!, p)) }
}

describe('comparing places', () => {
  it('prefers the darker of two equally clear places', () => {
    const { ranking, answer, verdicts } = compare([['Home', 5, 'town'], ['Moor', 5, 'country']])
    expect(ranking).toMatchObject({ best: 1, stay: false })
    expect(verdicts).toEqual(['Darker, with similar weather'])
    expect(answer).toBe('Moor is the best choice tonight. Compared with Home, it’s darker, with similar weather.')
  })

  it('never sends anyone to a dark place under thick cloud', () => {
    for (const cloud of [60, 80, 95]) {
      const { ranking, verdicts } = compare([['Home', 15, 'city'], ['Moor', cloud, 'country']])
      expect(ranking.best).toBe(0)
      expect(verdicts).toEqual(['Darker, but cloudier'])
    }
    expect(compare([['Home', 15, 'city'], ['Moor', 100, 'country']]).verdicts).toEqual(['Darker, but cloudy all night'])
  })

  it('accepts a little more cloud for a much darker sky, but not a lot', () => {
    expect(compare([['Home', 5, 'town'], ['Moor', 18, 'country']]).ranking).toMatchObject({ best: 1, stay: false })
    expect(compare([['Home', 5, 'town'], ['Moor', 38, 'country']]).ranking.best).toBe(0)
  })

  it('suggests staying when the gain is small', () => {
    const { ranking, answer } = compare([['Home', 20, 'village'], ['Next door', 16, 'village']])
    expect(ranking).toMatchObject({ best: 1, stay: true })
    expect(ranking.judged[1]!.total! - ranking.judged[0]!.total!).toBeLessThan(CLOSE)
    expect(answer).toBe('Stick with Home tonight. Next door is only slightly better.')
  })

  it('a bright Moon shrinks the reward for a darker sky, and says so', () => {
    const gain = (now: number) => {
      const night = tonight(0, now)
      return faintestOverhead(night, KESWICK, 'country')! - faintestOverhead(night, KESWICK, 'town')!
    }
    expect(gain(DARK_WEEK)).toBeCloseTo(1.5, 1)
    expect(gain(MOONLIT)).toBeLessThan(0.75)
    const { places, answer } = compare([['Home', 0, 'town'], ['Moor', 0, 'country']], MOONLIT)
    expect(moonHides(places[0]!, places[1]!)).toBe(true)
    expect(answer).toContain('Bright moonlight hides much of what a darker sky would add.')
    expect(compare([['Home', 0, 'town'], ['Moor', 0, 'country']]).answer).not.toContain('moonlight')
  })

  it('has a plain verdict for every mix', () => {
    const against = (cloud: number, sky: SkyLevel) => compare([['Home', 30, 'village'], ['Other', cloud, sky]]).verdicts[0]
    expect(against(5, 'country')).toBe('Darker and clearer')
    expect(against(60, 'country')).toBe('Darker, but cloudier')
    expect(against(5, 'city')).toBe('Less dark, but clearer')
    expect(against(60, 'city')).toBe('Less dark and cloudier')
    expect(against(5, 'village')).toBe('Clearer, and just as dark')
    expect(against(60, 'village')).toBe('Cloudier, and just as dark')
    expect(against(30, 'village')).toBe('Much the same')
  })

  it('copes with nowhere good, no cloud gaps and missing forecasts', () => {
    expect(compare([['Home', 70, 'town'], ['Moor', 60, 'country']]).answer).toMatch(/^None of these places looks good tonight\. Moor is the least bad, scoring \d+ out of 100\.$/)
    // On a poor night a dark sky earns nothing.
    expect(compare([['Home', 55, 'town'], ['Moor', 65, 'country']]).answer).toContain('Home is the least bad')
    expect(compare([['Home', 100, 'town'], ['Moor', 100, 'country']]).answer).toBe('None of these places has a clear, dark hour tonight.')
    expect(compare([['Home', null, 'town'], ['Moor', null, 'country']]).answer).toBe('There’s no forecast to compare tonight.')
    const one = compare([['Home', null, 'town'], ['Moor', 5, 'country']])
    expect(one.answer).toBe('Moor is the best choice tonight.')
    expect(compare([['Home', 5, 'town'], ['Moor', null, 'country']]).verdicts).toEqual(['No forecast for this night'])
  })

  it('points out a clearly better night at any of the places, and nothing less', () => {
    const HOUR = 3_600_000
    const week = (clearFrom: number) =>
      scoreWeek(comingNights(DARK_WEEK, KESWICK, KESWICK.zone), KESWICK, forecast(DARK_WEEK, (ms) => (ms >= DARK_WEEK + clearFrom * HOUR ? 2 : 35)), DARK_WEEK).nights
    const [cloudy, clearing] = [week(999), week(24)]
    const now = judge({ observer: KESWICK, night: cloudy[0]!, sky: 'town' })
    const find = (nights: NightScore[], sky: SkyLevel) =>
      betterElsewhen(now, [{ observer: KESWICK, sky: 'town', nights: cloudy }, { observer: KESWICK, sky, nights }])
    expect(find(clearing, 'town')).toMatchObject({ place: 1 })
    expect(find(clearing, 'town')!.night.nightsAhead).toBeGreaterThan(0)
    expect(betterElsewhen(now, [{ observer: KESWICK, sky: 'town', nights: cloudy }])).toBeNull()
  })

  it('handles a place that never gets dark', () => {
    const now = Date.parse('2027-06-21T12:00Z')
    const tromso = place('Tromsø')
    const night = tonight(0, now, tromso)
    const ranking = rankPlaces([{ observer: tromso, night, sky: 'country' }])
    expect(verdict({ name: 'A', night, sky: 'town', judged: ranking.judged[0]! }, { name: 'B', night, sky: 'country', judged: ranking.judged[0]! })).toBe('Never dark enough')
  })
})

describe('the list of places', () => {
  const spot = (name: string, latitude: number): Place => ({ name, region: '', latitude, longitude: 0, zone: 'Europe/London' })

  it('drops repeats and the main place, and stops at five', () => {
    const others = [spot('Main again', 50.001), spot('A', 51), spot('A again', 51.001), ...[52, 53, 54, 55].map((n) => spot(`P${n}`, n))]
    const list = tidy(others, spot('Main', 50))
    expect(list.map((p) => p.name)).toEqual(['A', 'P52', 'P53', 'P54'])
    expect(list.length + 1).toBe(MOST_PLACES)
  })
})

describe('UK dark sky places', () => {
  it('each has a secure source, a UK position rounded like any other, and its own key', () => {
    for (const p of DARK_PLACES) {
      expect(p.source).toMatch(/^https:\/\//)
      expect(p.latitude).toBeGreaterThan(49.9)
      expect(p.latitude).toBeLessThan(60.9)
      expect(p.longitude).toBeGreaterThan(-8.2)
      expect(p.longitude).toBeLessThan(1.8)
      expect([p.latitude, p.longitude]).toEqual([roundCoordinate(p.latitude), roundCoordinate(p.longitude)])
      expect(isDarkPlace(placeKey(p))).toBe(true)
    }
    expect(new Set(DARK_PLACES.map(placeKey)).size).toBe(DARK_PLACES.length)
  })

  it('measures straight-line distance and sorts nearest first', () => {
    // London to Edinburgh is 534 km.
    expect(distanceKm(place('London'), place('Edinburgh'))).toBeCloseTo(534, -1)
    expect(distanceKm(KESWICK, KESWICK)).toBe(0)
    const near = darkPlacesFrom(KESWICK)
    expect(near.map((n) => n.km)).toEqual(near.map((n) => n.km).sort((a, b) => a - b))
    expect(near[0]!.place.name).toBe('Northumberland')
    expect(distance(100, 'GB')).toBe('62 miles')
    expect(distance(100, 'FR')).toBe('100 km')
  })
})
