import { describe, expect, it, vi, afterEach } from 'vitest'
import { HOUR } from '../../src/engine'
import { BusyError, fetchForecast, isComplete, keepRecentRuns, parseEnsemble, parseForecast } from '../../src/weather/openMeteo'
import { forecast } from './helpers'

const time = Array.from({ length: 48 }, (_, i) => 1798675200 + i * 3600)
const flat = (v: unknown) => time.map(() => v)
const body = (extra = {}) => ({
  hourly: { time, cloud_cover: flat(20), relative_humidity_2m: flat(80), temperature_2m: flat(3), wind_speed_10m: flat(9), ...extra },
})
const runs = (n: number) => ({
  hourly: { time, cloud_cover: flat(10), ...Object.fromEntries(Array.from({ length: n - 1 }, (_, i) => [`cloud_cover_member${i + 1}`, flat(i)])) },
})
const NOW = Date.parse('2027-01-06T15:00Z')
const signal = () => new AbortController().signal
const respond = (answers: Record<string, () => Response>) => {
  const asked: string[] = []
  vi.stubGlobal('fetch', async (address: string) => {
    asked.push(address)
    return answers[new URL(address).hostname]!()
  })
  return asked
}
afterEach(() => vi.unstubAllGlobals())

describe('reading responses', () => {
  it('reads hourly weather, keeping gaps as gaps', () => {
    const parsed = parseForecast(body({ cloud_cover: [null, 'x', ...flat(5).slice(2)] }))
    expect(parsed.start).toBe(1798675200000)
    expect(parsed.cloud.slice(0, 3)).toEqual([null, null, 5])
  })
  it('refuses data that is missing, uneven or the wrong shape', () => {
    expect(() => parseForecast(null)).toThrow()
    expect(() => parseForecast({ hourly: {} })).toThrow()
    expect(() => parseForecast(body({ cloud_cover: flat(null) }))).toThrow('cloud_cover')
    expect(() => parseForecast(body({ wind_speed_10m: [1, 2] }))).toThrow('wind_speed_10m')
    expect(() => parseForecast(body({ time: time.map((t, i) => t + (i === 9 ? 60 : 0)) }))).toThrow('evenly')
  })
  it('reads every ensemble run and refuses too few', () => {
    expect(parseEnsemble(runs(51)).members).toHaveLength(51)
    expect(() => parseEnsemble(runs(3))).toThrow('Too few')
  })
})

describe('fetching', () => {
  it('sends rounded coordinates and nothing else personal', async () => {
    const asked = respond({
      'api.open-meteo.com': () => Response.json(body()), 'ensemble-api.open-meteo.com': () => Response.json(runs(51)),
    })
    const result = await fetchForecast({ latitude: 51.507351, longitude: -0.127758 }, signal())
    expect(result.ensemble!.members).toHaveLength(51)
    expect(result.hourly.start % HOUR).toBe(0)
    expect(asked).toHaveLength(2)
    for (const address of asked) {
      const { searchParams } = new URL(address)
      expect([searchParams.get('latitude'), searchParams.get('longitude')]).toEqual(['51.51', '-0.13'])
      expect(address).not.toContain('507351')
    }
  })
  it('keeps the forecast when only the ensemble fails', async () => {
    respond({ 'api.open-meteo.com': () => Response.json(body()), 'ensemble-api.open-meteo.com': () => new Response('', { status: 500 }) })
    expect((await fetchForecast({ latitude: 1, longitude: 2 }, signal())).ensemble).toBeNull()
  })
  it('tells apart a busy service and a broken one', async () => {
    const ensemble = { 'ensemble-api.open-meteo.com': () => Response.json(runs(51)) }
    respond({ ...ensemble, 'api.open-meteo.com': () => new Response('', { status: 429 }) })
    await expect(fetchForecast({ latitude: 1, longitude: 2 }, signal())).rejects.toBeInstanceOf(BusyError)
    respond({ ...ensemble, 'api.open-meteo.com': () => new Response('', { status: 503 }) })
    await expect(fetchForecast({ latitude: 1, longitude: 2 }, signal())).rejects.toThrow('503')
  })
})

describe('losing the ensemble for a moment', () => {
  const at = (hoursAgo: number, own = true) => {
    const f = forecast(NOW - hoursAgo * HOUR, () => 10)
    return own ? { ...f, ensemble: { ...f.ensemble!, fetchedAt: f.fetchedAt } } : { ...f, ensemble: null }
  }
  it('keeps runs less than six hours old, but not older ones', () => {
    const next = at(0, false)
    expect(keepRecentRuns(next, at(5)).ensemble).toEqual(at(5).ensemble)
    expect(keepRecentRuns(next, at(7)).ensemble).toBeNull()
    expect(keepRecentRuns(next, null)).toBe(next)
    // Kept twice, they still age from when they were downloaded.
    const kept = keepRecentRuns(at(2, false), at(5))
    expect(keepRecentRuns({ ...next, fetchedAt: NOW + 2 * HOUR }, kept).ensemble).toBeNull()
  })
  it('knows when a forecast needs another try', () => {
    expect(isComplete(at(0))).toBe(true)
    expect(isComplete(at(0, false))).toBe(false)
    expect(isComplete(keepRecentRuns(at(0, false), at(1)))).toBe(false)
  })
})
