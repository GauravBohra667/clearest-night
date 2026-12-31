/** The last forecast for recent places, kept on this device for use offline. */
import type { Forecast } from './types'

const KEY = 'clearest-night:forecasts'
/** The five being compared, and a few recent ones. */
const KEEP = 8

type Saved = Record<string, Forecast>

function isForecast(value: unknown): value is Forecast {
  const f = value as Partial<Forecast> | null
  const h = f?.hourly
  return (
    typeof f?.fetchedAt === 'number' && typeof h?.start === 'number' &&
    [h.cloud, h.humidity, h.temperature, h.wind].every(Array.isArray) &&
    (f.ensemble === null || Array.isArray(f.ensemble?.members))
  )
}

function readAll(): Saved {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, unknown> | null
    return Object.fromEntries(Object.entries(parsed ?? {}).filter((entry): entry is [string, Forecast] => isForecast(entry[1])))
  } catch {
    return {}
  }
}

export const loadForecast = (place: string): Forecast | null => readAll()[place] ?? null

export function saveForecast(place: string, forecast: Forecast): void {
  const newest = Object.entries({ ...readAll(), [place]: forecast })
    .sort(([, a], [, b]) => b.fetchedAt - a.fetchedAt)
    .slice(0, KEEP)
  try {
    localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(newest)))
  } catch {
    // Storage full or blocked: the forecast still shows, it just isn't kept.
  }
}
