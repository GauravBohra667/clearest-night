import { apparentAltitude, compassPoint, darknessAt, moonHorizontal } from '../engine'
import type { Place } from '../places/place'
import type { HourScore } from '../scoring/week'
import { clock } from './format'
import { DARKNESS_WORDS } from './NightTimeline'
import { windSpeed } from './units'

/** The same information as the chart, as numbers. */
export function HourTable({ hours, place }: { hours: HourScore[]; place: Place }) {
  return (
    <details className="more">
      <summary>Hour by hour in numbers</summary>
      <div className="table-scroll" tabIndex={0} role="region" aria-label="Hour by hour in numbers">
        <table>
          <thead>
            <tr>
              <th scope="col">From</th><th scope="col">Score</th><th scope="col">Cloud</th><th scope="col">Sky</th>
              <th scope="col">Moon</th><th scope="col">Humidity</th><th scope="col">Wind</th>
            </tr>
          </thead>
          <tbody>
            {hours.map(({ start, end, score, weather, sunAltitude, moonAltitude, past }) => (
              <tr key={start} className={past ? 'past' : undefined}>
                <th scope="row">{clock(start, place.zone)}</th>
                <td>{score === null ? 'No data' : Math.round(score)}{past && ' (over)'}</td>
                <td>{weather ? `${Math.round(weather.cloud)}%` : 'No data'}</td>
                <td>{DARKNESS_WORDS[darknessAt(sunAltitude)]}</td>
                <td>
                  {moonAltitude > 0
                    ? `${Math.round(apparentAltitude(moonAltitude))}° up, ${compassPoint(moonHorizontal((start + end) / 2, place).azimuth)}`
                    : 'down'}
                </td>
                <td>{weather ? `${Math.round(weather.humidity)}%` : 'No data'}</td>
                <td>{weather ? windSpeed(weather.wind) : 'No data'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  )
}
