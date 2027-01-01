import {
  HOUR, apparentAltitude, compassPoint, darknessAt, moonEdgeAltitude, moonHorizontal, sunAltitude,
  type Darkness, type Interval, type Night,
} from '../engine'
import type { Place } from '../places/place'
import type { NightScore } from '../scoring/week'
import { cloudLevel } from './answer'
import { CloudIcon } from './CloudIcon'
import { clock, hourTicks, longest } from './format'
import { TimelineKey } from './TimelineKey'
import type { NightTime } from './useNightTime'

export const DARKNESS_WORDS: Record<Darkness, string> = {
  day: 'daylight',
  civil: 'bright twilight',
  nautical: 'deep twilight',
  astronomical: 'almost fully dark',
  dark: 'fully dark',
}

interface Props {
  night: Night
  place: Place
  time: NightTime
  /** Missing for dates outside the forecast. */
  scored: NightScore | null
}

export function NightTimeline({ night, place, time, scored }: Props) {
  const { range, ms } = time
  const span = range.end - range.start
  const at = (ms: number) => ((Math.min(range.end, Math.max(range.start, ms)) - range.start) / span) * 100
  const bar = ({ start, end }: Interval) => ({ left: `${at(start)}%`, width: `${at(end) - at(start)}%` })
  const inRange = (interval: Interval) => interval.end > range.start && interval.start < range.end

  const best = scored?.best ?? null

  const moon = moonHorizontal(ms, place)
  const moonText =
    moonEdgeAltitude(ms, place) >= 0
      ? `Moon ${Math.max(0, Math.round(apparentAltitude(moon.altitude)))}° up in the ${compassPoint(moon.azimuth)}`
      : 'Moon below the horizon'
  const hour = scored?.hours.find((h) => h.start <= ms && h.end > ms)
  const weatherText = hour?.weather && hour.score !== null
    ? ` ${Math.round(hour.weather.cloud)}% cloud. Score ${Math.round(hour.score)} out of 100.`
    : ''
  const details = `${DARKNESS_WORDS[darknessAt(sunAltitude(ms, place))]}. ${moonText}.${weatherText}`
  const reading = `${clock(ms, place.zone)}: ${details}`

  const dark = longest(night.sun.dark)
  const layers = [
    { stage: 'civil', intervals: night.sun.belowHorizon },
    { stage: 'nautical', intervals: night.sun.belowCivil },
    { stage: 'astronomical', intervals: night.sun.belowNautical },
    { stage: 'dark', intervals: night.sun.dark },
  ]

  const hours = scored?.hasForecast ? scored.hours.filter(inRange) : []
  const bestShown = best !== null && inRange(best)

  return (
    <div className="timeline">
      <div className={bestShown ? 'plot has-best' : 'plot'}>
        {/* One band behind every row, so it's plain which pictures belong to the best hours. */}
        {bestShown && (
          <div className="best-layer"><span className="best-hours" style={bar(best)}><b>Best hours</b></span></div>
        )}
        {hours.length > 0 && (
          <>
            <div className="row row-score">
              <span className="row-name">Score</span>
              <div className="track">
                {hours.map((h) => {
                  if (h.score === null) return null
                  const isBest = best !== null && h.start < best.end && h.end > best.start
                  return (
                    <span key={h.start} className={`column${isBest ? ' is-best' : ''}${h.past ? ' is-past' : ''}`} style={bar(h)}>
                      <i style={{ height: `${h.score}%` }} />
                      <em>{Math.round(h.score)}</em>
                    </span>
                  )
                })}
              </div>
            </div>
            <div className="row">
              <span className="row-name">Cloud</span>
              <div className="track">
                {hours.map((h) => h.weather && (
                  <span key={h.start} className={h.past ? 'cloud-hour is-past' : 'cloud-hour'} style={bar(h)}>
                    <CloudIcon level={cloudLevel(h.weather.cloud)} />
                  </span>
                ))}
              </div>
            </div>
          </>
        )}
        <div className="row">
          <span className="row-name">Darkness</span>
          <div className="track sky">
            {layers.flatMap(({ stage, intervals }) =>
              intervals.filter(inRange).map((interval) => (
                <span key={`${stage}${interval.start}`} className={`sky-${stage}`} style={bar(interval)} />
              )),
            )}
            {dark && inRange(dark) && <span className="sky-label" style={bar(dark)}>Fully dark</span>}
          </div>
        </div>
        <div className="row">
          <span className="row-name">Moon</span>
          <div className="track">
            {night.moon.up.some(inRange)
              ? night.moon.up.filter(inRange).map((interval) => (
                  <span key={interval.start} className="bar-moon" style={bar(interval)} />
                ))
              : <span className="track-empty">Not up</span>}
          </div>
        </div>
        <div className="row axis" aria-hidden="true">
          <span className="row-name" />
          <div className="track">
            {hourTicks(range.start, range.end, place.zone, span > 19 * HOUR ? 4 : 2).map((tick) => (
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
          id="scrub" type="range" min={0} max={time.steps} value={time.step} aria-valuetext={reading}
          onChange={(event) => time.setStep(Number(event.target.value))}
        />
      </div>
      <p className="reading">
        <span><strong>{clock(ms, place.zone)}</strong> {details.charAt(0).toUpperCase() + details.slice(1)}</span>
        {time.live && <span className="now-note"> That’s now.</span>}
        {time.canGoLive && !time.live && (
          <button type="button" className="link" onClick={time.goLive}>Back to now</button>
        )}
      </p>
      <TimelineKey forecast={hours.length > 0} best={bestShown} past={hours.some((h) => h.past)} />
    </div>
  )
}
