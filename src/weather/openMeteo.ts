/**
 * Hourly forecasts from Open-Meteo (https://open-meteo.com, CC BY 4.0).
 * Sends only coordinates rounded to two decimals, about one kilometre.
 */
import { HOUR } from '../engine'
import { roundCoordinate } from '../places/place'
import type { CloudEnsemble, Forecast, HourlyWeather } from './types'

const FORECAST = 'https://api.open-meteo.com/v1/forecast'
const ENSEMBLE = 'https://ensemble-api.open-meteo.com/v1/ensemble'
/** ECMWF's ensemble: 51 runs, and it reaches all seven nights. */
const ENSEMBLE_MODEL = 'ecmwf_ifs025'
const TIMEOUT = 15_000
/** The answer waits for the ensemble, so don't let a slow one hold it up. */
const ENSEMBLE_TIMEOUT = 8_000

interface Spot {
  latitude: number
  longitude: number
}

/** Yesterday to eight days ahead covers seven nights in any time zone. */
function url(endpoint: string, spot: Spot, extra: Record<string, string>): string {
  return `${endpoint}?${new URLSearchParams({
    latitude: roundCoordinate(spot.latitude).toFixed(2),
    longitude: roundCoordinate(spot.longitude).toFixed(2),
    timeformat: 'unixtime',
    past_days: '1',
    forecast_days: '9',
    ...extra,
  })}`
}

export class BusyError extends Error {}

async function getJson(address: string, signal: AbortSignal): Promise<unknown> {
  const response = await fetch(address, { signal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT)]) })
  if (response.status === 429) throw new BusyError('The weather service is limiting requests')
  if (!response.ok) throw new Error(`Weather request failed (${response.status})`)
  return response.json()
}

type Series = Array<number | null>

/** Check the response really is evenly spaced hourly data before trusting it. */
function readHourly(body: unknown): { start: number; series: Map<string, Series> } {
  const hourly = (body as { hourly?: Record<string, unknown> } | null)?.hourly
  const time = hourly?.time
  if (!hourly || !Array.isArray(time) || time.length < 24) throw new Error('No hourly data in the response')
  const start = Number(time[0]) * 1000
  if (!Number.isFinite(start) || time.some((t, i) => Number(t) * 1000 !== start + i * HOUR)) {
    throw new Error('Hours in the response are not evenly spaced')
  }
  const series = new Map<string, Series>()
  for (const [name, values] of Object.entries(hourly)) {
    if (name === 'time' || !Array.isArray(values) || values.length !== time.length) continue
    series.set(name, values.map((v) => (typeof v === 'number' && Number.isFinite(v) ? v : null)))
  }
  return { start, series }
}

export function parseForecast(body: unknown): HourlyWeather {
  const { start, series } = readHourly(body)
  const need = (name: string): Series => {
    const values = series.get(name)
    if (!values || values.every((v) => v === null)) throw new Error(`No ${name} in the response`)
    return values
  }
  return {
    start,
    cloud: need('cloud_cover'),
    humidity: need('relative_humidity_2m'),
    temperature: need('temperature_2m'),
    wind: need('wind_speed_10m'),
  }
}

export function parseEnsemble(body: unknown): CloudEnsemble {
  const { start, series } = readHourly(body)
  const members = [...series]
    .filter(([name, values]) => name.startsWith('cloud_cover') && values.some((v) => v !== null))
    .map(([, values]) => values)
  if (members.length < 10) throw new Error('Too few runs in the ensemble')
  return { start, members }
}

const fetchEnsemble = (spot: Spot, signal: AbortSignal): Promise<CloudEnsemble> =>
  getJson(url(ENSEMBLE, spot, { hourly: 'cloud_cover', models: ENSEMBLE_MODEL }), signal).then(parseEnsemble)

export async function fetchForecast(spot: Spot, signal: AbortSignal): Promise<Forecast> {
  const short = AbortSignal.any([signal, AbortSignal.timeout(ENSEMBLE_TIMEOUT)])
  const [hourly, ensemble] = await Promise.all([
    getJson(url(FORECAST, spot, { hourly: 'cloud_cover,relative_humidity_2m,temperature_2m,wind_speed_10m' }), signal).then(parseForecast),
    // Worth one retry, but losing it must not lose the forecast.
    fetchEnsemble(spot, short).catch(() => (short.aborted ? null : fetchEnsemble(spot, short))).catch(() => null),
  ])
  const fetchedAt = Date.now()
  return { fetchedAt, hourly, ensemble: ensemble && { ...ensemble, fetchedAt } }
}

/** The ensemble is only recalculated every six hours, so this is still current. */
const RUNS_LAST = 6 * HOUR

/** If the ensemble didn't load this time, keep using a recent one rather than lose it. */
export function keepRecentRuns(next: Forecast, previous: Forecast | null): Forecast {
  const kept = previous?.ensemble
  if (next.ensemble || !kept?.fetchedAt || next.fetchedAt - kept.fetchedAt > RUNS_LAST) return next
  return { ...next, ensemble: kept }
}

/** True if the ensemble came with this forecast, not missing or kept from earlier. */
export const isComplete = ({ ensemble, fetchedAt }: Forecast): boolean => ensemble?.fetchedAt === fetchedAt
