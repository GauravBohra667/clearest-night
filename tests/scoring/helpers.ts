import { DAY, HOUR } from '../../src/engine'
import type { Forecast } from '../../src/weather/types'

type AtHour = (ms: number) => number

/** A made-up forecast for tests only. Starts a day before `now`, like the real one. */
export function forecast(now: number, cloud: AtHour, options: { humidity?: AtHour; wind?: AtHour; members?: AtHour[] | null; days?: number } = {}): Forecast {
  const { humidity = () => 60, wind = () => 8, members, days = 10 } = options
  const start = Math.floor((now - DAY) / DAY) * DAY
  const series = (f: AtHour) => Array.from({ length: days * 24 }, (_, i) => f(start + i * HOUR))
  return {
    fetchedAt: now,
    hourly: { start, cloud: series(cloud), humidity: series(humidity), temperature: series(() => 4), wind: series(wind) },
    ensemble: members === null ? null : { start, members: (members ?? Array.from({ length: 51 }, () => cloud)).map(series) },
  }
}
