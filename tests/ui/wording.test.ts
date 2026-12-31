import { describe, expect, it } from 'vitest'
import { DAY, HOUR, describeDarkness, describeNight, moonNight, subtractIntervals, upcomingNight } from '../../src/engine'
import { parseResults } from '../../src/places/geocoding'
import { EXAMPLE_PLACE, roundCoordinate } from '../../src/places/place'
import { clock, clockChange, duration, hourTicks } from '../../src/ui/format'
import { moonFreeDark, summarise } from '../../src/ui/summary'
import { PLACES, place } from '../engine/helpers'

const summary = (name: string, iso: string) => {
  const p = place(name)
  return summarise(describeNight(Date.parse(iso), p, p.zone), p.zone)
}

describe('the headline', () => {
  it('gives dark hours on an ordinary night', () => {
    expect(summary('Keswick', '2026-12-31T18:00Z')).toEqual({
      headline: 'Fully dark from 18:11 to 06:20',
      detail: 'That’s 12 h 9 min of proper darkness. The Moon, 38% lit, rises at 02:25, so the sky is darkest before then.',
    })
  })
  it('is honest when it never gets dark', () => {
    expect(summary('Edinburgh', '2026-06-21T20:00Z').headline).toBe('It never gets fully dark')
    expect(summary('Tromsø', '2026-06-21T20:00Z').headline).toBe('The Sun doesn’t set')
    expect(summary('South Pole', '2026-06-21T12:00Z').headline).toBe('Dark all day and all night')
  })
  it('says so when a bright Moon is up all night', () => {
    expect(summary('London', '2026-12-23T20:00Z').detail).toContain('Moon')
  })
  it('never prints a broken value, for any place, all year', () => {
    for (const p of PLACES) {
      for (let day = 0; day < 365; day += 3) {
        const dark = describeDarkness(Date.UTC(2027, 0, 1, 12) + day * DAY, p, p.zone)
        const night = { ...dark, moon: moonNight(dark, p, dark.sun) }
        const { headline, detail } = summarise(night, p.zone)
        expect(`${headline} ${detail}`).not.toMatch(/NaN|undefined|null|Infinity|-\d/)
        const free = moonFreeDark(night)
        if (free) expect(free.end).toBeGreaterThan(free.start)
      }
    }
  })
})

describe('which night is "tonight"', () => {
  const { zone } = EXAMPLE_PLACE
  it.each([
    ['01:00, still last evening', '2026-12-31T01:00Z', '2026-12-30'],
    ['10:00, after sunrise, looks ahead', '2026-12-31T10:00Z', '2026-12-31'],
    ['20:00', '2026-12-31T20:00Z', '2026-12-31'],
  ])('%s', (_, iso, date) => {
    expect(upcomingNight(Date.parse(iso), EXAMPLE_PLACE, zone).date).toBe(date)
  })
})

describe('intervals and formatting', () => {
  it('subtracts one set of intervals from another', () => {
    const night = [{ start: 0, end: 10 }]
    expect(subtractIntervals(night, [])).toEqual(night)
    expect(subtractIntervals(night, [{ start: 3, end: 5 }])).toEqual([{ start: 0, end: 3 }, { start: 5, end: 10 }])
    expect(subtractIntervals(night, [{ start: -5, end: 20 }])).toEqual([])
    expect(subtractIntervals(night, [{ start: 10, end: 20 }])).toEqual(night)
  })
  it('formats durations and rounds clock times to the nearest minute', () => {
    expect([30 * 60_000, HOUR, 90 * 60_000].map(duration)).toEqual(['30 min', '1 h', '1 h 30 min'])
    expect(clock(Date.parse('2026-12-31T23:59:40Z'), 'Europe/London')).toBe('00:00')
  })
  it('puts ticks on whole local hours through a clock change and in half-hour zones', () => {
    const start = Date.parse('2027-03-27T18:10Z')
    const labels = hourTicks(start, start + 14 * HOUR, 'Europe/London', 2).map((t) => clock(t, 'Europe/London'))
    expect(labels).toEqual(['20:00', '22:00', '00:00', '02:00', '04:00', '06:00', '08:00'])
    for (const zone of ['Asia/Kathmandu', 'Australia/Lord_Howe']) {
      const from = Date.parse('2027-04-03T08:10Z')
      for (const t of hourTicks(from, from + 20 * HOUR, zone, 1)) expect(clock(t, zone)).toMatch(/:00$/)
    }
  })
  it('notices clock changes', () => {
    const p = place('London')
    expect(clockChange(describeNight(Date.parse('2027-03-27T20:00Z'), p, p.zone), p.zone)).toBe(60)
    expect(clockChange(describeNight(Date.parse('2027-10-30T20:00Z'), p, p.zone), p.zone)).toBe(-60)
    expect(clockChange(describeNight(Date.parse('2027-01-10T20:00Z'), p, p.zone), p.zone)).toBe(0)
  })
})

describe('place search', () => {
  const raw = (id: number, country_code: string, extra = {}) => ({
    id, name: 'Keswick', latitude: 54.60123, longitude: -3.12987, timezone: 'Europe/London', country_code, country: country_code, ...extra,
  })
  it('ranks a big city above a namesake village in the reader’s own country', () => {
    const results = [
      raw(1, 'US', { name: 'Sydney', population: 800 }),
      raw(2, 'US', { name: 'Sidney', population: 20_000 }),
      raw(3, 'AU', { name: 'Sydney', population: 4_600_000 }),
    ]
    expect(parseResults({ results }, 'US', 'sydney').map((p) => p.id)).toEqual([3, 1, 2])
  })
  it('prefers the reader’s country between similar places and rounds coordinates', () => {
    const found = parseResults({ results: [raw(1, 'US'), raw(2, 'GB')] }, 'GB')
    expect(found.map((p) => p.id)).toEqual([2, 1])
    expect(found[0]).toMatchObject({ latitude: 54.6, longitude: -3.13 })
  })
  it('copes with empty and malformed responses', () => {
    expect(parseResults({ generationtime_ms: 1 })).toEqual([])
    expect(parseResults(null)).toEqual([])
    expect(parseResults({ results: [{ id: 'x' }, raw(3, 'GB', { timezone: undefined })] })).toEqual([])
  })
  it('rounds to about a kilometre', () => {
    expect(roundCoordinate(-0.127758)).toBe(-0.13)
  })
})
