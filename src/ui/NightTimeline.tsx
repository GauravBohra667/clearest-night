import { useState, type ReactNode } from 'react'
import {
  HOUR, MINUTE, apparentAltitude, compassPoint, darknessAt, moonEdgeAltitude, moonHorizontal, sunAltitude,
  type Darkness, type Interval, type Night,
} from '../engine'
import type { Place } from '../places/place'
import type { HourScore, NightScore } from '../scoring/week'
import { clock, hourTicks, longest } from './format'

export const DARKNESS_WORDS: Record<Darkness, string> = {
  day: 'daylight',
  civil: 'bright twilight',
  nautical: 'deep twilight',
  astronomical: 'almost fully dark',
  dark: 'fully dark',
}

/** Sunset to sunrise with an hour either side, or the whole day if the Sun does neither. */
export function timelineRange(night: Night): Interval {
  const { sunset, sunrise } = night.sun
  // Whole ten-minute steps, so the slider stops on round times.
  const step = 10 * MINUTE
  return {
    start: sunset === null ? night.start : Math.max(night.start, Math.floor((sunset - HOUR) / step) * step),
    end: sunrise === null ? night.end : Math.min(night.end, Math.ceil((sunrise + HOUR) / step) * step),
  }
}

interface Props {
  night: Night
  place: Place
  now: number
  /** Missing for dates outside the forecast. */
  scored: NightScore | null
}

export function NightTimeline({ night, place, now, scored }: Props) {
  const range = timelineRange(night)
  const span = range.end - range.start
  const at = (ms: number) => ((Math.min(range.end, Math.max(range.start, ms)) - range.start) / span) * 100
  const bar = ({ start, end }: Interval) => ({ left: `${at(start)}%`, width: `${at(end) - at(start)}%` })
  const inRange = (interval: Interval) => interval.end > range.start && interval.start < range.end

  const best = scored?.best ?? null
  const isNow = now > range.start && now < range.end
  const [chosen, setChosen] = useState<number | null>(null)
  const steps = Math.floor(span / (10 * MINUTE))
  const toStep = (ms: number) => Math.max(0, Math.min(steps, Math.round((ms - range.start) / (10 * MINUTE))))
  const step = chosen ?? toStep(isNow ? now : best?.start ?? night.sun.darkestAt)
  const ms = isNow && chosen === null ? now : range.start + step * 10 * MINUTE

  const moon = moonHorizontal(ms, place)
  const moonText =
    moonEdgeAltitude(ms, place) >= 0
      ? `Moon ${Math.max(0, Math.round(apparentAltitude(moon.altitude)))}° up in the ${compassPoint(moon.azimuth)}`
      : 'Moon below the horizon'
  const hour = scored?.hours.find((h) => h.start <= ms && h.end > ms)
  const weatherText = hour?.weather && hour.score !== null
    ? ` ${Math.round(hour.weather.cloud)}% cloud. Score ${Math.round(hour.score)} out of 100.`
    : ''
  const reading = `${clock(ms, place.zone)}: ${DARKNESS_WORDS[darknessAt(sunAltitude(ms, place))]}. ${moonText}.${weatherText}`

  const dark = longest(night.sun.dark)
  const layers = [
    { stage: 'civil', intervals: night.sun.belowHorizon },
    { stage: 'nautical', intervals: night.sun.belowCivil },
    { stage: 'astronomical', intervals: night.sun.belowNautical },
    { stage: 'dark', intervals: night.sun.dark },
  ]

  /** One column per hour, 0 to 100 tall, with the number above when there's room. */
  const columns = (kind: string, value: (h: HourScore) => number | null) =>
    scored?.hours.filter(inRange).map((h) => {
      const v = value(h)
      if (v === null) return null
      const isBest = best !== null && h.start < best.end && h.end > best.start
      return (
        <span key={h.start} className={`column ${kind}${isBest ? ' is-best' : ''}${h.past ? ' is-past' : ''}`} style={bar(h)}>
          <i style={{ height: `${v}%` }} />
          <em>{Math.round(v)}</em>
        </span>
      )
    })

  const row = (name: ReactNode, track: ReactNode, tall = false) => (
    <div className={tall ? 'row row-tall' : 'row'}>
      <span className="row-name">{name}</span>
      <div className="track">{track}</div>
    </div>
  )

  return (
    <div className="timeline">
      <div className="plot">
        {best && inRange(best) && (
          <div className="row best-row">
            <span className="row-name" />
            <div className="track"><span className="best-hours" style={bar(best)}>Best hours</span></div>
          </div>
        )}
        {scored?.hasForecast && row('Score', columns('column-score', (h) => h.score), true)}
        {scored?.hasForecast && row(<>Cloud <small>% cover</small></>, columns('column-cloud', (h) => h.weather?.cloud ?? null), true)}
        <div className="row">
          <span className="row-name">Sky</span>
          <div className="track sky">
            {layers.flatMap(({ stage, intervals }) =>
              intervals.filter(inRange).map((interval) => (
                <span key={`${stage}${interval.start}`} className={`sky-${stage}`} style={bar(interval)} />
              )),
            )}
            {dark && inRange(dark) && <span className="sky-label" style={bar(dark)}>Fully dark</span>}
          </div>
        </div>
        {row('Moon', night.moon.up.some(inRange)
          ? night.moon.up.filter(inRange).map((interval) => (
              <span key={interval.start} className="bar bar-moon" style={bar(interval)} />
            ))
          : <span className="track-empty">Not up</span>)}
        {night.planets.filter((p) => p.window).map((p) => (
          <div className="row" key={p.name}>
            <span className="row-name">{p.name}</span>
            <div className="track"><span className="bar bar-planet" style={bar(p.window!)} /></div>
          </div>
        ))}
        <div className="row axis" aria-hidden="true">
          <span className="row-name" />
          <div className="track">
            {hourTicks(range.start, range.end, place.zone, span > 19 * HOUR ? 4 : 2).map((tick) => (
              <span key={tick} className="tick" style={{ left: `${at(tick)}%` }}>{clock(tick, place.zone)}</span>
            ))}
          </div>
        </div>
        <div className={best && inRange(best) ? 'cursor-layer below-label' : 'cursor-layer'} aria-hidden="true">
          <span className="cursor" style={{ left: `${at(ms)}%` }} />
        </div>
      </div>
      <div className="scrub">
        <label className="row-name" htmlFor="scrub">Time</label>
        <input
          id="scrub" type="range" min={0} max={steps} value={step} aria-valuetext={reading}
          onChange={(event) => setChosen(Number(event.target.value))}
        />
      </div>
      <p className="reading">
        {reading}
        {isNow && chosen === null && <span className="now-note"> That’s now.</span>}
        {isNow && chosen !== null && (
          <button type="button" className="link" onClick={() => setChosen(null)}>Back to now</button>
        )}
      </p>
    </div>
  )
}
