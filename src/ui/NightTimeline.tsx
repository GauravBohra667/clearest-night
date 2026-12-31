import { useState } from 'react'
import {
  HOUR, MINUTE, SUN_LIMITS, apparentAltitude, compassPoint, darknessAt, moonEdgeAltitude, moonHorizontal, sunAltitude,
  type Darkness, type Interval, type Night,
} from '../engine'
import type { Place } from '../places/place'
import { clock, hourTicks, longest } from './format'

const DARKNESS_WORDS: Record<Darkness, string> = {
  day: 'daylight',
  civil: 'bright twilight',
  nautical: 'deep twilight',
  astronomical: 'almost fully dark',
  dark: 'fully dark',
}

/** Sunset to sunrise with an hour either side, or the whole day if the Sun does neither. */
export function timelineRange(night: Night): Interval {
  const { sunset, sunrise } = night.sun
  return {
    start: sunset === null ? night.start : Math.max(night.start, sunset - HOUR),
    end: sunrise === null ? night.end : Math.min(night.end, sunrise + HOUR),
  }
}

export function NightTimeline({ night, place, now }: { night: Night; place: Place; now: number }) {
  const range = timelineRange(night)
  const span = range.end - range.start
  const at = (ms: number) => ((Math.min(range.end, Math.max(range.start, ms)) - range.start) / span) * 100
  const bar = ({ start, end }: Interval) => ({ left: `${at(start)}%`, width: `${at(end) - at(start)}%` })
  const inRange = (interval: Interval) => interval.end > range.start && interval.start < range.end

  const isNow = now > range.start && now < range.end
  const [chosen, setChosen] = useState<number | null>(null)
  const steps = Math.floor(span / (10 * MINUTE))
  const step = Math.min(steps, chosen ?? Math.round(((isNow ? now : night.sun.darkestAt) - range.start) / (10 * MINUTE)))
  const ms = isNow && chosen === null ? now : range.start + step * 10 * MINUTE

  const moon = moonHorizontal(ms, place)
  const moonText =
    moonEdgeAltitude(ms, place) >= 0
      ? `Moon ${Math.max(0, Math.round(apparentAltitude(moon.altitude)))}° up in the ${compassPoint(moon.azimuth)}`
      : 'Moon below the horizon'
  const reading = `${clock(ms, place.zone)}: ${DARKNESS_WORDS[darknessAt(sunAltitude(ms, place))]}. ${moonText}.`

  const dark = longest(night.sun.dark)
  const layers = [
    { stage: 'civil', limit: SUN_LIMITS.sunset, intervals: night.sun.belowHorizon },
    { stage: 'nautical', limit: SUN_LIMITS.civil, intervals: night.sun.belowCivil },
    { stage: 'astronomical', limit: SUN_LIMITS.nautical, intervals: night.sun.belowNautical },
    { stage: 'dark', limit: SUN_LIMITS.astronomical, intervals: night.sun.dark },
  ]

  return (
    <section className="timeline" aria-labelledby="timeline-title">
      <h2 id="timeline-title">Through the night</h2>
      <div className="plot">
        <div className="row">
          <span className="row-name">Sky</span>
          <div className="track sky">
            {layers.flatMap(({ stage, intervals }) =>
              intervals.filter(inRange).map((interval) => (
                <span key={`${stage}${interval.start}`} className={`sky-${stage}`} style={bar(interval)} />
              )),
            )}
            {dark && inRange(dark) && (
              <span className="sky-label" style={bar(dark)}>Fully dark</span>
            )}
          </div>
        </div>
        <div className="row">
          <span className="row-name">Moon</span>
          <div className="track">
            {night.moon.up.filter(inRange).map((interval) => (
              <span key={interval.start} className="bar bar-moon" style={bar(interval)} />
            ))}
            {!night.moon.up.some(inRange) && <span className="track-empty">Not up</span>}
          </div>
        </div>
        {night.planets.filter((p) => p.window).map((p) => (
          <div className="row" key={p.name}>
            <span className="row-name">{p.name}</span>
            <div className="track">
              <span className="bar bar-planet" style={bar(p.window!)} />
            </div>
          </div>
        ))}
        <div className="row axis" aria-hidden="true">
          <span className="row-name" />
          <div className="track">
            {hourTicks(range.start, range.end, place.zone, span > 17 * HOUR ? 4 : 2).map((tick) => (
              <span key={tick} className="tick" style={{ left: `${at(tick)}%` }}>{clock(tick, place.zone)}</span>
            ))}
          </div>
        </div>
        <div className="cursor-layer" aria-hidden="true">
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
    </section>
  )
}
