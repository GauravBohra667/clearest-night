import { describe, expect, it } from 'vitest'
import { DAY, HOUR } from '../../src/engine'
import { bestBlock, blockScore } from '../../src/scoring/block'
import { confidenceFor } from '../../src/scoring/confidence'
import {
  cloudFactor, darknessFactor, factorsFor, humidityFactor, moonFactor, scoreHour, windFactor, type Conditions,
} from '../../src/scoring/score'
import { WORTH_GOING, comingNights, scoreWeek } from '../../src/scoring/week'
import { PLACES, place } from '../engine/helpers'
import { forecast } from './helpers'

const PERFECT: Conditions = { cloud: 0, humidity: 50, wind: 5, sunAltitude: -30, moonAltitude: -10, moonLit: 0 }
const range = (from: number, to: number, step = 1) =>
  Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step)

describe('scoring an hour', () => {
  it('a perfect hour scores 100', () => expect(scoreHour(PERFECT)).toBe(100))

  it('heavy cloud always scores low, whatever else is true', () => {
    for (const cloud of range(80, 100)) {
      for (const humidity of [0, 50, 100]) for (const wind of [0, 20, 80]) for (const moonLit of [0, 0.5, 1]) {
        for (const moonAltitude of [-20, 40]) for (const sunAltitude of [-50, -18, -10]) {
          expect(scoreHour({ cloud, humidity, wind, moonLit, moonAltitude, sunAltitude })).toBeLessThanOrEqual(20)
        }
      }
    }
    expect(scoreHour({ ...PERFECT, cloud: 100 })).toBe(0)
  })

  it('no single good thing can make a cloudy or bright hour worth going out for', () => {
    expect(scoreHour({ ...PERFECT, cloud: 60 })).toBeLessThan(WORTH_GOING)
    expect(scoreHour({ ...PERFECT, sunAltitude: -11 })).toBeLessThan(WORTH_GOING)
    expect(scoreHour({ ...PERFECT, sunAltitude: -5 })).toBe(0)
  })

  it('more cloud, damp, wind, moon or twilight never raises the score', () => {
    const falls = (values: number[], f: (x: number) => number) => {
      const results = values.map(f)
      results.forEach((r, i) => {
        expect(r).toBeGreaterThanOrEqual(0)
        expect(r).toBeLessThanOrEqual(1)
        if (i > 0) expect(r).toBeLessThanOrEqual(results[i - 1]!)
      })
    }
    falls(range(0, 100), cloudFactor)
    falls(range(0, 100), humidityFactor)
    falls(range(0, 200), windFactor)
    falls(range(-90, 90), darknessFactor)
    falls(range(-90, 90), (alt) => moonFactor(alt, 1))
    falls(range(0, 1, 0.05), (lit) => moonFactor(45, lit))
  })

  it('a Moon below the horizon costs nothing, however full', () => {
    expect(moonFactor(-0.1, 1)).toBe(1)
    expect(moonFactor(0.01, 1)).toBeGreaterThan(0.95)
  })

  it('factors multiply to the score', () => {
    const c = { cloud: 30, humidity: 85, wind: 20, sunAltitude: -16, moonAltitude: 20, moonLit: 0.4 }
    const f = factorsFor(c)
    expect(scoreHour(c)).toBeCloseTo(100 * f.cloud * f.darkness * f.moon * f.humidity * f.wind, 10)
  })
})

describe('the best block', () => {
  const bruteForce = (scores: number[]) => {
    const bar = Math.max(...scores) * 0.75
    let best = -Infinity
    for (let a = 0; a < scores.length; a++) {
      for (let b = a + 1; b <= scores.length; b++) best = Math.max(best, scores.slice(a, b).reduce((s, x) => s + x - bar, 0))
    }
    return best
  }
  it('picks a long good spell over one slightly better hour', () => {
    expect(bestBlock([0, 80, 82, 78, 81, 10, 85, 5])).toEqual({ from: 1, to: 5 })
  })
  it('does not stretch across a cloudy gap or missing data', () => {
    expect(bestBlock([90, 90, 0, 0, 90])).toEqual({ from: 0, to: 2 })
    expect(bestBlock([90, null, 90, 90])).toEqual({ from: 2, to: 4 })
  })
  it('is at least one hour, and nothing when nothing counts', () => {
    expect(bestBlock([0, 0, 12, 0])).toEqual({ from: 2, to: 3 })
    expect(bestBlock([0, 0])).toBeNull()
    expect(bestBlock([null, null])).toBeNull()
    expect(bestBlock([])).toBeNull()
  })
  it('matches checking every possible run', () => {
    let seed = 7
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    for (let i = 0; i < 500; i++) {
      const scores = Array.from({ length: 14 }, () => Math.round(random() * 100))
      const { from, to } = bestBlock(scores)!
      const bar = Math.max(...scores) * 0.75
      expect(scores.slice(from, to).reduce((s, x) => s + x - bar, 0)).toBeCloseTo(bruteForce(scores), 6)
    }
  })
  it('trims short spells a little', () => {
    expect(blockScore([80, 80, 80], { from: 0, to: 3 })).toBe(80)
    expect(blockScore([80], { from: 0, to: 1 })).toBeCloseTo(68)
    expect(blockScore([80, 80, 80, 80], { from: 0, to: 4 })).toBe(80)
  })
})

describe('confidence', () => {
  const runs = (good: number, bad: number) => [...Array(good).fill(true), ...Array(bad).fill(false)] as boolean[]
  it('falls for later nights even when every run agrees', () => {
    const values = range(0, 6).map((n) => confidenceFor(n, true, runs(51, 0)))
    values.forEach((c, i) => i > 0 && expect(c.value).toBeLessThan(values[i - 1]!.value))
    expect(values.map((c) => c.level)).toEqual(['high', 'high', 'high', 'medium', 'medium', 'low', 'low'])
  })
  it('counts agreement with the verdict, good or bad', () => {
    expect(confidenceFor(0, true, runs(20, 31))).toMatchObject({ level: 'low', agreeing: 20, runs: 51 })
    expect(confidenceFor(0, false, runs(20, 31))).toMatchObject({ level: 'medium', agreeing: 31 })
  })
  it('never claims high confidence without an ensemble', () => {
    for (const n of range(0, 6)) expect(confidenceFor(n, true, null).level).not.toBe('high')
  })
})

describe('the week', () => {
  const keswick = place('Keswick')
  const now = Date.parse('2027-01-04T15:00Z')
  const week = (f: ReturnType<typeof forecast>, at = now, p = keswick) => scoreWeek(comingNights(at, p, p.zone), p, f, at)

  it('finds the one clear night', () => {
    const clear = Date.parse('2027-01-07T12:00Z')
    const { best, worthGoing, ranked, nights } = week(forecast(now, (ms) => (ms > clear && ms < clear + DAY ? 5 : 95)))
    expect(nights).toHaveLength(7)
    expect(ranked).toHaveLength(7)
    expect(worthGoing).toBe(true)
    expect(best!.night.date).toBe('2027-01-07')
    expect(best!.score).toBeGreaterThan(80)
  })
  it('finds the clear spell inside a night', () => {
    const from = Date.parse('2027-01-05T21:00Z')
    const { best } = week(forecast(now, (ms) => (ms >= from && ms <= from + 4 * HOUR ? 0 : 100)))
    expect(new Date(best!.best!.start).toISOString()).toBe('2027-01-05T21:00:00.000Z')
    expect(new Date(best!.best!.end).toISOString()).toBe('2027-01-06T01:00:00.000Z')
  })
  it('says a cloudy week is not worth it, but still names the least bad night', () => {
    const { best, worthGoing, saferBet } = week(forecast(now, () => 90))
    expect(worthGoing).toBe(false)
    expect(best!.score).toBeLessThanOrEqual(20)
    expect(saferBet).toBeNull()
  })
  it('does not count hours that are already over', () => {
    const late = Date.parse('2027-01-05T03:20Z')
    const tonight = week(forecast(late, () => 0), late).nights[0]!
    expect(tonight.night.date).toBe('2027-01-04')
    expect(tonight.best!.start).toBe(late)
    expect(tonight.hours.filter((h) => h.past).length).toBeGreaterThan(8)
  })
  it('offers a safer bet when a sooner night is nearly as good', () => {
    const { best, saferBet } = week(forecast(now, (ms) => (ms > now + 5 * DAY ? 0 : ms < now + DAY ? 8 : 90)))
    expect(best!.nightsAhead).toBeGreaterThan(3)
    expect(saferBet!.nightsAhead).toBe(0)
  })
  it('is not taken in by a clear forecast that most runs contradict', () => {
    const lucky = forecast(now, () => 5, { members: [...Array(9).fill(() => 5), ...Array(42).fill(() => 90)] as Array<() => number> })
    const { nights } = week(lucky)
    // Main forecast 5%, average of the runs 75%: 26% tonight, 61% by the end of the week.
    expect(nights[0]!.best!.cloud).toBeCloseTo(26, 0)
    expect(nights[6]!.best!.cloud).toBeCloseTo(61, 0)
    expect(nights[6]!.score).toBeLessThan(WORTH_GOING)
    // Only 9 of 51 back it, so tonight can't be recommended either.
    expect(nights[0]).toMatchObject({ score: WORTH_GOING - 1, outvoted: true })
    expect(week(lucky).worthGoing).toBe(false)
  })
  it('still offers a night that a fair minority of runs back, with low confidence', () => {
    const split = forecast(now, () => 5, { members: [...Array(20).fill(() => 5), ...Array(31).fill(() => 90)] as Array<() => number> })
    const [tonight] = week(split).nights
    expect(tonight).toMatchObject({ outvoted: false, confidence: { agreeing: 20, level: 'low' } })
    expect(tonight!.score).toBeGreaterThanOrEqual(WORTH_GOING)
  })
  it('an overcast night is confidently poor when every run says so', () => {
    const [tonight] = week(forecast(now, () => 100)).nights
    expect(tonight).toMatchObject({ score: 0, best: null, everDark: true, confidence: { level: 'high', agreeing: 51 } })
  })
  it('a run with a clear spell at another time disagrees with a poor verdict', () => {
    const spell = (ms: number) => (ms >= now + 6 * HOUR && ms <= now + 10 * HOUR ? 0 : 100)
    const [tonight] = week(forecast(now, () => 100, { members: [...Array(20).fill(spell), ...Array(31).fill(() => 100)] as Array<typeof spell> })).nights
    expect(tonight!.rating).toBe('poor')
    expect(tonight!.confidence.agreeing).toBe(31)
  })
  it('confidence drops when runs disagree', () => {
    const f = forecast(now, () => 5, { members: [...Array(30).fill(() => 5), ...Array(21).fill(() => 95)] as Array<() => number> })
    const tonight = week(f).nights[0]!
    expect(tonight.confidence).toMatchObject({ agreeing: 30, runs: 51, level: 'medium' })
  })
  it('nights beyond a saved forecast are marked, ranked last, and never scored', () => {
    const { nights, ranked, best } = week(forecast(now, () => 10, { days: 4 }))
    const without = nights.filter((n) => !n.hasForecast)
    expect(without.length).toBeGreaterThan(2)
    expect(without.every((n) => n.score === 0 && n.best === null)).toBe(true)
    expect(ranked.at(-1)!.hasForecast).toBe(false)
    expect(best!.hasForecast).toBe(true)
  })
  it('gives no good night where the Sun never sets', () => {
    const june = Date.parse('2027-06-20T15:00Z')
    const { best, worthGoing } = week(forecast(june, () => 0), june, place('Tromsø'))
    expect(best).toBeNull()
    expect(worthGoing).toBe(false)
  })
  it('a perfectly clear Edinburgh midsummer is still not called good', () => {
    const june = Date.parse('2027-06-20T15:00Z')
    const { best, worthGoing } = week(forecast(june, () => 0), june, place('Edinburgh'))
    expect(best).not.toBeNull()
    expect(worthGoing).toBe(false)
  })
  it('works everywhere, all year, through clock changes', () => {
    for (const p of PLACES) {
      for (const iso of ['2027-01-20', '2027-03-25', '2027-04-02', '2027-06-20', '2027-10-28']) {
        const at = Date.parse(`${iso}T09:00Z`)
        const { nights } = week(forecast(at, (ms) => (ms / HOUR) % 100), at, p)
        expect(new Set(nights.map((n) => n.night.date)).size).toBe(7)
        for (const { score, best, hours } of nights) {
          expect(score).toBeGreaterThanOrEqual(0)
          expect(score).toBeLessThanOrEqual(100)
          for (const h of hours) expect(Number.isFinite(h.score)).toBe(true)
          if (best) expect(best.end - best.start).toBeGreaterThan(0)
        }
      }
    }
  })
})
