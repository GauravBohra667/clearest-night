/** Clock changes, midnight, hemispheres and places where it never gets dark. */
import { describe, expect, it } from 'vitest'
import {
  DAY, HOUR, MINUTE, describeNight, findCrossings, findIntervals, fromLocal, isValidZone, nightWindow, phaseName, toLocal, zoneOffset,
} from './engine'
import { place } from './helpers'

const clock = (ms: number, zone: string) => {
  const t = toLocal(ms, zone)
  return `${String(t.hour).padStart(2, '0')}:${String(t.minute).padStart(2, '0')}`
}
const nightAt = (name: string, iso: string, offset = 0) => {
  const p = place(name)
  return describeNight(Date.parse(iso), p, p.zone, offset)
}

describe('time zones and clock changes', () => {
  it('the UK spring night of 27 March 2027 is 23 hours long, the autumn one 25', () => {
    const spring = nightWindow(Date.parse('2027-03-27T20:00Z'), 'Europe/London')
    expect(spring.date).toBe('2027-03-27')
    expect((spring.end - spring.start) / HOUR).toBe(23)
    const autumn = nightWindow(Date.parse('2027-10-30T20:00Z'), 'Europe/London')
    expect((autumn.end - autumn.start) / HOUR).toBe(25)
  })
  it('Lord Howe Island changes by half an hour', () => {
    const night = nightWindow(Date.parse('2027-04-03T10:00Z'), 'Australia/Lord_Howe')
    expect((night.end - night.start) / HOUR).toBe(24.5)
  })
  it('handles offsets that are not whole hours', () => {
    expect(zoneOffset(Date.parse('2026-06-01T00:00Z'), 'Asia/Kathmandu')).toBe(345)
    expect(clock(fromLocal(2026, 6, 1, 12, 0, 'Asia/Kathmandu'), 'Asia/Kathmandu')).toBe('12:00')
  })
  it('times the clocks skip or repeat still give a sensible instant', () => {
    expect(clock(fromLocal(2027, 3, 28, 1, 30, 'Europe/London'), 'Europe/London')).toBe('02:30')
    expect(new Date(fromLocal(2027, 10, 31, 1, 30, 'Europe/London')).toISOString()).toBe('2027-10-31T00:30:00.000Z')
  })
  it('noon round-trips for a year in every test zone', () => {
    for (const zone of ['Europe/London', 'Australia/Sydney', 'Australia/Lord_Howe', 'America/St_Johns', 'Pacific/Apia']) {
      for (let day = 0; day < 365; day++) {
        const d = new Date(Date.UTC(2027, 0, 1 + day))
        const noon = fromLocal(2027, d.getUTCMonth() + 1, d.getUTCDate(), 12, 0, zone)
        expect(toLocal(noon, zone)).toMatchObject({ day: d.getUTCDate(), hour: 12, minute: 0 })
      }
    }
  })
  it('1am belongs to the evening before, and noon starts a new night', () => {
    expect(nightWindow(Date.parse('2026-12-31T23:30Z'), 'Europe/London').date).toBe('2026-12-31')
    expect(nightWindow(Date.parse('2027-01-01T01:00Z'), 'Europe/London').date).toBe('2026-12-31')
    expect(nightWindow(Date.parse('2027-01-01T12:00Z'), 'Europe/London').date).toBe('2027-01-01')
  })
  it('seven nights in a row join up without gaps across a clock change', () => {
    const now = Date.parse('2027-03-25T20:00Z')
    for (let i = 0; i < 6; i++) {
      expect(nightWindow(now, 'Europe/London', i).end).toBe(nightWindow(now, 'Europe/London', i + 1).start)
    }
  })
  it('rejects a made-up zone', () => {
    expect(isValidZone('Europe/London')).toBe(true)
    expect(isValidZone('Mars/Olympus')).toBe(false)
  })
})

describe('darkness through the year', () => {
  it('Keswick on New Year\'s Eve has a long dark night crossing midnight', () => {
    const { sun, start, end } = nightAt('Keswick', '2026-12-31T16:00Z')
    expect(sun.darkest).toBe('dark')
    expect(sun.dark).toHaveLength(1)
    expect(sun.darkMs / HOUR).toBeGreaterThan(11)
    expect(sun.sunset!).toBeGreaterThan(start)
    expect(sun.sunset!).toBeLessThan(sun.dark[0]!.start)
    expect(sun.dark[0]!.end).toBeLessThan(sun.sunrise!)
    expect(sun.sunrise!).toBeLessThan(end)
  })
  it('Edinburgh in June has a sunset but never gets fully dark', () => {
    const { sun } = nightAt('Edinburgh', '2026-06-21T20:00Z')
    expect(sun.sunset).not.toBeNull()
    expect(sun.dark).toEqual([])
    expect(sun.darkest).toBe('nautical')
  })
  it('Tromsø has midnight sun in June and no sunrise in December', () => {
    const june = nightAt('Tromsø', '2026-06-21T20:00Z').sun
    expect(june).toMatchObject({ sunset: null, sunrise: null, belowHorizon: [], darkest: 'day' })
    const december = nightAt('Tromsø', '2026-12-21T20:00Z').sun
    expect(december).toMatchObject({ sunset: null, sunrise: null, darkest: 'dark' })
    expect(december.belowHorizon).toHaveLength(1)
    expect(december.darkMs / HOUR).toBeGreaterThan(10)
  })
  it('the South Pole is dark all day in June and light all day in December', () => {
    const june = nightAt('South Pole', '2026-06-21T12:00Z')
    expect(june.sun.darkMs).toBe(june.end - june.start)
    expect(nightAt('South Pole', '2026-12-21T12:00Z').sun.darkest).toBe('day')
  })
  it('seasons are reversed in Sydney', () => {
    const june = nightAt('Sydney', '2026-06-21T10:00Z').sun.darkMs
    const december = nightAt('Sydney', '2026-12-21T10:00Z').sun.darkMs
    expect(june).toBeGreaterThan(december)
  })
  it('Quito gets about the same darkness all year', () => {
    const june = nightAt('Quito', '2026-06-21T23:00Z').sun.darkMs
    const december = nightAt('Quito', '2026-12-21T23:00Z').sun.darkMs
    expect(Math.abs(june - december)).toBeLessThan(15 * MINUTE)
  })
})

describe('Moon and planets', () => {
  it('names phases, including the wrap from 360 back to 0', () => {
    expect([0, 358, 45, 90, 135, 180, 225, 270, 315].map(phaseName)).toEqual([
      'New moon', 'New moon', 'Waxing crescent', 'First quarter', 'Waxing gibbous', 'Full moon',
      'Waning gibbous', 'Last quarter', 'Waning crescent',
    ])
  })
  it('a full Moon is up for most of a night, a new Moon for hardly any of it', () => {
    // Full on 28 August 2026, new on 12 August 2026 (total solar eclipse).
    const full = nightAt('London', '2026-08-27T21:00Z')
    expect(full.moon.name).toBe('Full moon')
    expect(full.moon.illuminated).toBeGreaterThan(0.99)
    const fresh = nightAt('London', '2026-08-12T21:00Z')
    expect(fresh.moon.name).toBe('New moon')
    expect(fresh.moon.illuminated).toBeLessThan(0.01)
  })
  it('planet times always fall inside the night, with the planet above the haze', () => {
    for (const name of ['Keswick', 'Quito', 'Sydney', 'Tromsø', 'South Pole']) {
      for (let day = 0; day < 365; day += 20) {
        const night = nightAt(name, new Date(Date.UTC(2027, 0, 1, 18) + day * DAY).toISOString())
        for (const planet of night.planets) {
          expect(planet.visible).toBe(planet.window !== null)
          if (!planet.window || !planet.best) continue
          expect(planet.window.start).toBeGreaterThanOrEqual(night.start)
          expect(planet.window.end).toBeLessThanOrEqual(night.end)
          expect(planet.best.ms).toBeGreaterThanOrEqual(planet.window.start)
          expect(planet.best.ms).toBeLessThanOrEqual(planet.window.end)
          expect(planet.best.altitude).toBeGreaterThan(4.9)
        }
      }
    }
  })
})

describe('finding crossings', () => {
  it('finds a brief peak that falls between samples', () => {
    const peak = 33 * MINUTE
    const f = (ms: number) => 1 - ((ms - peak) / (2 * MINUTE)) ** 2
    const found = findCrossings(f, 0, HOUR)
    expect(found.map((c) => c.direction)).toEqual(['up', 'down'])
    expect(found[0]!.ms / MINUTE).toBeCloseTo(31, 1)
    expect(found[1]!.ms / MINUTE).toBeCloseTo(35, 1)
  })
  it('keeps intervals that are already open at the start or still open at the end', () => {
    expect(findIntervals(() => 1, 0, HOUR)).toEqual([{ start: 0, end: HOUR }])
    expect(findIntervals(() => -1, 0, HOUR)).toEqual([])
  })
})
