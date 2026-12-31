/** A stand-in weather service, so tests don't depend on real weather. */
import type { Page } from '@playwright/test'

const HOUR = 3_600_000
const DAY = 24 * HOUR
const CORS = { 'access-control-allow-origin': '*' }
type AtHour = (ms: number, latitude: number) => number

export const NOW = Date.parse('2026-12-31T18:00:00Z')
/** Clear on Saturday 2 January from 20:00 to 01:00, thick cloud otherwise. */
export const oneClearSpell: AtHour = (ms) =>
  ms >= Date.parse('2027-01-02T20:00Z') && ms <= Date.parse('2027-01-03T01:00Z') ? 3 : 96

export async function mockWeather(page: Page, cloud: AtHour = oneClearSpell, agreeing = 45): Promise<string[]> {
  const asked: string[] = []
  const start = Math.floor(NOW / DAY) * DAY - DAY
  const times = Array.from({ length: 240 }, (_, i) => start + i * HOUR)
  const time = times.map((t) => t / 1000)
  const flat = (v: number) => times.map(() => v)
  await page.route('https://api.open-meteo.com/**', (route) => {
    asked.push(route.request().url())
    const latitude = Number(new URL(route.request().url()).searchParams.get('latitude'))
    return route.fulfill({
      headers: CORS,
      json: { hourly: { time, cloud_cover: times.map((ms) => cloud(ms, latitude)), relative_humidity_2m: flat(70), temperature_2m: flat(2), wind_speed_10m: flat(10) } },
    })
  })
  await page.route('https://ensemble-api.open-meteo.com/**', (route) => {
    asked.push(route.request().url())
    const latitude = Number(new URL(route.request().url()).searchParams.get('latitude'))
    const members = Array.from({ length: 51 }, (_, i) => [
      i === 0 ? 'cloud_cover' : `cloud_cover_member${String(i).padStart(2, '0')}`,
      i < agreeing ? times.map((ms) => cloud(ms, latitude)) : flat(100),
    ])
    return route.fulfill({ headers: CORS, json: { hourly: { time, ...Object.fromEntries(members) } } })
  })
  return asked
}

export async function breakWeather(page: Page, status = 503): Promise<void> {
  await page.route(/https:\/\/(ensemble-)?api\.open-meteo\.com\//, (route) => route.fulfill({ status, headers: CORS }))
}
