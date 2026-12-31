import ICAL from 'ical.js'
import { describe, expect, it } from 'vitest'
import { isValidZone } from '../../src/engine'
import type { Place } from '../../src/places/place'
import { comingNights, scoreWeek, type BestHours, type NightScore } from '../../src/scoring/week'
import { calendarFile } from '../../src/share/calendar'
import { readShared, shareLink } from '../../src/share/link'
import { wrap } from '../../src/share/picture'
import { fileName, planFor } from '../../src/share/plan'
import { PLACES, place } from '../engine/helpers'
import { forecast } from '../scoring/helpers'

const NOW = Date.parse('2027-01-06T15:00Z')
const SITE = 'https://clearest-night.pages.dev/'
const named = (name: string, region = 'Somewhere; with, marks\\'): Place => ({ ...place(name), region })

function planAt(where: Place, now = NOW) {
  const week = scoreWeek(comingNights(now, where, where.zone), where, forecast(now, () => 5), now)
  return planFor(week.best as NightScore & { best: BestHours }, where, now)
}
const parse = (text: string) => new ICAL.Event(new ICAL.Component(ICAL.parse(text)).getFirstSubcomponent('vevent')!)

describe('the calendar file', () => {
  it('is read back correctly by a separate calendar library, everywhere we test', () => {
    // Polar places may have no dark hours on this date.
    const places = PLACES.filter((p) => p.name !== 'South Pole')
    for (const { name } of places) {
      const where = named(name)
      const plan = planAt(where)
      const link = shareLink(SITE, where, plan.date)
      const event = parse(calendarFile(plan, link, NOW))
      expect(event.startDate.toJSDate().getTime()).toBe(Math.floor(plan.start / 1000) * 1000)
      expect(event.endDate.toJSDate().getTime()).toBe(plan.end)
      expect(event.summary).toBe(`Stargazing: ${name}`)
      expect(event.location).toBe(`${name}, Somewhere; with, marks\\`)
      expect(event.description).toContain(link)
      expect(event.description).toContain('Weather data by Open-Meteo.com')
    }
  })

  it('keeps lines within 75 bytes, with Windows line ends', () => {
    const plan = planAt(named('Tromsø', 'Ærøskøbing 🌌 '.repeat(12)))
    const text = calendarFile(plan, SITE, NOW)
    expect(text.replaceAll('\r\n', '')).not.toMatch(/[\r\n]/)
    for (const line of text.split('\r\n')) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75)
    expect(parse(text).location).toContain('Ærøskøbing 🌌')
  })

  it('uses the same ID for the same night and place, so it updates rather than repeats', () => {
    const plan = planAt(named('Keswick'))
    expect(parse(calendarFile(plan, SITE, NOW)).uid).toBe(parse(calendarFile(plan, SITE, NOW + 5e6)).uid)
  })
})

describe('the words we share', () => {
  it('never say "tonight" or "now", which would be wrong later', () => {
    const during = planAt(named('Keswick'), Date.parse('2027-01-06T20:20Z'))
    expect(`${during.headline} ${during.detail}`).not.toMatch(/tonight|now/i)
    expect(during.headline).toMatch(/^\w+ night, \d\d:\d\d to \d\d:\d\d$/)
  })
  it('makes safe file names', () => {
    expect(fileName(planAt(named('Tromsø')))).toMatch(/^stargazing-troms-?\w*-2027-01-\d\d$/)
    expect(fileName({ ...planAt(named('Keswick')), place: { ...named('Keswick'), name: '../..\\東京' } })).toMatch(/^stargazing-2027-01-\d\d$/)
  })
  it('wraps text to fit, and marks anything cut', () => {
    const fits = (line: string) => line.length <= 10
    expect(wrap('one two three four', fits, 3)).toEqual(['one two', 'three four'])
    expect(wrap('one two three four five six', fits, 2)).toEqual(['one two', 'three fou…'])
  })
})

describe('shared links', () => {
  const read = (link: string) => readShared(new URL(link).hash, isValidZone)

  it('come back as the same place and night', () => {
    for (const { name } of PLACES) {
      const where = named(name, 'Région, 日本 & more #1')
      expect(read(shareLink(`${SITE}#old`, where, '2027-01-08'))).toEqual({ place: { ...where }, night: '2027-01-08' })
    }
  })

  it('keep the place after the #, and only to about 1 km', () => {
    const link = shareLink(SITE, { ...named('Keswick'), latitude: 54.601234, longitude: -3.134567 }, null)
    const { pathname, search, hash } = new URL(link)
    expect(pathname + search).toBe('/')
    expect(new URLSearchParams(hash.slice(1)).get('at')).toBe('54.6,-3.13')
  })

  it('don’t call your own position "My location" on someone else’s screen', () => {
    expect(read(shareLink(SITE, { ...named('Keswick'), name: 'My location' }, null))!.place.name).toBe('Shared location')
  })

  it('refuse nonsense, and clean up names', () => {
    const zone = 'zone=Europe/London'
    for (const bad of ['', '#', '#night-title', `#at=54.6,-3.13`, `#at=95,0&${zone}`, `#at=10,190&${zone}`, `#at=a,b&${zone}`, '#at=1,1&zone=Mars/Base']) {
      expect(readShared(bad, isValidZone)).toBeNull()
    }
    const odd = readShared(`#at=1,1&${zone}&name=${encodeURIComponent('A\u202Eb\n' + 'x'.repeat(200))}&night=2027-02-31`, isValidZone)!
    expect(odd.place.name).toBe(`Ab${'x'.repeat(58)}`)
    expect(odd.night).toBeNull()
  })
})
