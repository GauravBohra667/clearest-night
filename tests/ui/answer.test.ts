import { describe, expect, it } from 'vitest'
import { DAY, HOUR } from '../../src/engine'
import { comingNights, scoreWeek } from '../../src/scoring/week'
import { guessCountry } from '../../src/places/home'
import { CLOUD_LEVELS, ago, answerFor, cloudLevel, cloudWords, confidenceText, noHoursText } from '../../src/ui/answer'
import { temperature, windSpeed } from '../../src/ui/units'
import { PLACES, place } from '../engine/helpers'
import { forecast } from '../scoring/helpers'

const NOW = Date.parse('2027-01-04T15:00Z')
type Options = Parameters<typeof forecast>[2]
const answer = (cloud: (ms: number) => number, options: Options = {}, now = NOW, p = place('Keswick')) =>
  answerFor(scoreWeek(comingNights(now, p, p.zone), p, forecast(now, cloud, options), now), p.zone, now)
const between = (from: string, to: string) => (ms: number) => (ms >= Date.parse(from) && ms <= Date.parse(to) ? 2 : 98)

describe('the answer', () => {
  it('names the night, the hours and why', () => {
    expect(answer(between('2027-01-07T20:00Z', '2027-01-08T01:00Z'))).toEqual({
      headline: 'Thursday night, 20:00 to 01:00',
      detail: 'Clear skies (2% cover), fully dark, no moonlight. Around 4°C.',
    })
  })
  it('spells out hours that fall after midnight', () => {
    const { headline, detail } = answer(between('2027-01-08T02:00Z', '2027-01-08T05:00Z'))
    expect(headline).toBe('Thursday night, 02:00 to 05:00')
    expect(detail).toContain('That’s early on Friday morning.')
  })
  it('says "now" once the best spell has begun', () => {
    const now = Date.parse('2027-01-04T21:20Z')
    expect(answer(between('2027-01-04T19:00Z', '2027-01-05T00:00Z'), {}, now).headline).toBe('Tonight, now until 00:00')
  })
  it('is honest about a hopeless week and gives the reason', () => {
    const { headline, detail } = answer(() => 85)
    expect(headline).toBe('No good nights this week')
    expect(detail).toMatch(/^Cloud is the main problem\. The least bad is .+ scoring \d+ out of 100\./)
  })
  it('blames cloud, not daylight, for a completely overcast week', () => {
    const { headline, detail } = answer(() => 100)
    expect(headline).toBe('No good nights this week')
    expect(detail).toContain('Thick cloud')
  })
  it('explains a week where one hopeful forecast is outvoted', () => {
    const p = place('Keswick')
    const members = [...Array(5).fill(() => 5), ...Array(46).fill(() => 85)] as Array<() => number>
    const f = forecast(NOW, () => 5, { members })
    const { headline, detail } = answerFor(scoreWeek(comingNights(NOW, p, p.zone), p, f, NOW), p.zone, NOW)
    expect(headline).toBe('No good nights this week')
    expect(detail).toContain('hardly any of the other forecast runs agree')
  })
  it('does not blame the weather for midsummer light', () => {
    const june = Date.parse('2027-06-20T15:00Z')
    expect(answer(() => 0, {}, june, place('Edinburgh')).detail).toContain('doesn’t get properly dark')
    expect(answer(() => 0, {}, june, place('Tromsø')).headline).toBe('Too light for stargazing')
  })
  it('mentions damp and wind when they matter', () => {
    const { detail } = answer(() => 0, { humidity: () => 97, wind: () => 32 })
    expect(detail).toContain('damp')
    expect(detail).toContain('windy')
  })
  it('admits when a saved forecast runs out', () => {
    expect(answer(() => 5, { days: 4 }).detail).toMatch(/only covers \d of the next 7 nights/)
  })
  it('never prints a broken value', () => {
    for (const p of PLACES) {
      for (let day = 0; day < 365; day += 45) {
        const { headline, detail } = answer((ms) => (ms / HOUR * 7) % 100, {}, Date.UTC(2027, 0, 1, 9) + day * DAY, p)
        expect(`${headline} ${detail}`).not.toMatch(/NaN|undefined|null|Infinity/)
      }
    }
  })
})

describe('small wording', () => {
  it('draws cloud to match the words for it', () => {
    const words = { clear: /clear skies$/, some: /^some cloud$/, cloudy: /^(a lot of|thick) cloud$/ }
    for (let percent = 0; percent <= 100; percent++) expect(cloudWords(percent)).toMatch(words[cloudLevel(percent)])
    expect(CLOUD_LEVELS.map((l) => l.level)).toEqual(Object.keys(words))
  })

  it('says why a night has no hours to offer', () => {
    const p = place('Keswick')
    const [overcast] = scoreWeek(comingNights(NOW, p, p.zone), p, forecast(NOW, () => 100), NOW).nights
    expect(noHoursText(overcast!)).toBe('Cloudy all night')
    const t = place('Tromsø')
    const june = Date.parse('2027-06-20T15:00Z')
    const [light] = scoreWeek(comingNights(june, t, t.zone), t, forecast(june, () => 0), june).nights
    expect(noHoursText(light!)).toBe('Never dark enough')
  })
  it('guesses the country from the clock when the language is misleading', () => {
    expect(guessCountry('en-US', 'Europe/London')).toBe('GB')
    expect(guessCountry('en-US', 'America/Chicago')).toBe('US')
    expect(guessCountry('en-US', 'Asia/Kolkata')).toBeUndefined()
    expect(guessCountry('fr-FR', 'Europe/Paris')).toBe('FR')
    expect(guessCountry('!', 'Europe/Paris')).toBeUndefined()
  })
  it('confidence', () => {
    expect(confidenceText({ level: 'high', value: 0.9, agreeing: 47, runs: 51 }, 0, true)).toBe('47 of 51 forecast runs agree.')
    expect(confidenceText({ level: 'high', value: 0.9, agreeing: 47, runs: 51 }, 0, false)).toBe('47 of 51 forecast runs also show no good spell.')
    expect(confidenceText({ level: 'low', value: 0.5, agreeing: 47, runs: 51 }, 5, true)).toContain('check again')
    expect(confidenceText({ level: 'low', value: 0.2, agreeing: 9, runs: 51 }, 1, true)).toContain('Most runs are cloudier')
    expect(confidenceText({ level: 'low', value: 0.2, agreeing: 9, runs: 51 }, 1, false)).not.toContain('cloudier')
    expect(confidenceText({ level: 'medium', value: 0.7, agreeing: null, runs: null }, 0, true)).toContain('couldn’t compare')
  })
  it('ages and units', () => {
    expect([0, 5 * 60_000, HOUR, 5 * HOUR, 2.5 * DAY].map(ago)).toEqual(['just now', '5 minutes ago', '1 hour ago', '5 hours ago', '2 days ago'])
    expect([temperature(-0.3, 'GB'), temperature(10, 'US'), windSpeed(16.1, 'GB'), windSpeed(16.1, 'FR')]).toEqual(['0°C', '50°F', '10 mph', '16 km/h'])
  })
})
