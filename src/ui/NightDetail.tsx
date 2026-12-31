import { useMemo } from 'react'
import { completeNight, type DarkNight, type PlanetNight } from '../engine'
import type { Place } from '../places/place'
import type { NightScore } from '../scoring/week'
import { OUTVOTED, cloudWords, noHoursText, reasonFor } from './answer'
import { brightnessInWords, clock, clockChange, heightInWords, longDate, percent } from './format'
import { HourTable } from './HourTable'
import { MoonDisc } from './MoonDisc'
import { NightTimeline } from './NightTimeline'
import { RATING_WORDS } from './ScoreGauge'
import { summarise } from './summary'
import { Term } from './Term'

const listOf = (names: string[]) => new Intl.ListFormat('en-GB').format(names)

function PlanetEntry({ planet, zone }: { planet: PlanetNight; zone: string }) {
  const { window, best } = planet
  if (!window || !best) return null
  return (
    <li>
      <h3>{planet.name}</h3>
      <p className="planet-when">{clock(window.start, zone)} to {clock(window.end, zone)}</p>
      <p>
        {brightnessInWords(planet.magnitude)}. Best at {clock(best.ms, zone)},{' '}
        {heightInWords(best.altitude)} in the {best.direction} ({Math.round(best.altitude)}°{'\u00a0'}up).
      </p>
    </li>
  )
}

interface Props {
  dark: DarkNight
  place: Place
  now: number
  scored: NightScore | null
}

/** One night in full: timeline, planets, Moon and Sun. */
export function NightDetail({ dark, place, now, scored }: Props) {
  const night = useMemo(() => completeNight(dark, place), [dark, place])
  const { zone } = place
  const { moon, sun } = night
  const sky = summarise(night, zone)
  const forecast = scored?.hasForecast ? scored : null
  const visible = night.planets.filter((p) => p.window).sort((a, b) => a.window!.start - b.window!.start)
  const hidden = night.planets.filter((p) => !p.window).map((p) => p.name)
  const change = clockChange(night, zone)
  const cloud = forecast?.best?.cloud ?? (forecast?.everDark ? 100 : undefined)

  return (
    <>
      <div className="night-summary">
        <p>
          <strong>{sky.headline}.</strong> {sky.detail}
        </p>
        {forecast?.best ? (
          <p>
            <strong>Score {forecast.score}, {RATING_WORDS[forecast.rating].toLowerCase()}.</strong>{' '}
            {reasonFor(forecast.best)}
            {forecast.outvoted && ` ${OUTVOTED}, so we’ve marked it down.`}
          </p>
        ) : (
          <p className={forecast ? undefined : 'muted'}>
            {forecast
              ? `Score 0. ${noHoursText(forecast)}.`
              : 'There’s no cloud forecast for this date, so this shows the sky only.'}
          </p>
        )}
      </div>

      <NightTimeline night={night} place={place} now={now} scored={forecast} />
      {change !== 0 && (
        <p className="note">
          The clocks go {change > 0 ? 'forward' : 'back'} by {Math.abs(change) === 60 ? 'an hour' : `${Math.abs(change)} minutes`} during
          this night. All times are what a local clock will show.
        </p>
      )}
      {forecast && (
        <>
          <p className="source">Weather data by <a href="https://open-meteo.com/">Open-Meteo.com</a>. Scores are our own.</p>
          <HourTable hours={forecast.hours} place={place} />
        </>
      )}

      <div className="columns">
        <section aria-labelledby="planets-title">
          <h3 id="planets-title">Planets {cloud !== undefined && cloud >= 50 ? 'above the cloud' : 'you can see'}</h3>
          {cloud !== undefined && cloud >= 50 && (
            <p className="muted">These are up, but {cloudWords(cloud)} is forecast, so you may not see them.</p>
          )}
          {visible.length > 0 ? (
            <ul className="planets">
              {visible.map((p) => <PlanetEntry key={p.name} planet={p} zone={zone} />)}
            </ul>
          ) : (
            <p>No planets are high enough in a dark enough sky.</p>
          )}
          {hidden.length > 0 && visible.length > 0 && (
            <p className="muted">
              Not well placed: {listOf(hidden)} (too low, or only up while the sky is bright).
            </p>
          )}
          <p className="muted">
            Heights are measured in{' '}
            <Term meaning="The horizon is 0° and straight overhead is 90°. A fist held at arm’s length covers about 10°.">
              degrees
            </Term>
            . You don’t need any equipment for these.
          </p>
        </section>

        <section aria-label="Moon and Sun">
          <h3>The Moon</h3>
          <div className="moon">
            <MoonDisc illuminated={moon.illuminated} waxing={moon.waxing} southern={place.latitude < 0} />
            <p>
              <strong>{moon.name}</strong>
              <span>{percent(moon.illuminated)} lit</span>
            </p>
          </div>
          <dl className="facts">
            {moon.rises.map((ms) => (
              <div key={ms}><dt>Rises</dt><dd>{clock(ms, zone)}</dd></div>
            ))}
            {moon.sets.map((ms) => (
              <div key={ms}><dt>Sets</dt><dd>{clock(ms, zone)}</dd></div>
            ))}
            {moon.rises.length + moon.sets.length === 0 && (
              <div><dt>Rise and set</dt><dd>{moon.state === 'up-all-night' ? 'Up all day and night' : 'Doesn’t rise'}</dd></div>
            )}
          </dl>
          <h3 className="sun-title">The Sun</h3>
          <dl className="facts">
            <div><dt>Sets</dt><dd>{sun.sunset === null ? 'Doesn’t set' : clock(sun.sunset, zone)}</dd></div>
            <div>
              <dt>
                <Term meaning="Properly dark: the Sun is more than 18° below the horizon, so none of its light reaches the sky. Astronomers call this the end of astronomical twilight.">
                  Fully dark
                </Term>
              </dt>
              <dd>
                {sun.dark.length === 0
                  ? 'Never'
                  : sun.dark.map(({ start, end }) => (
                      <span key={start}>{clock(start, zone)} to {clock(end, zone)}</span>
                    ))}
              </dd>
            </div>
            <div><dt>Rises</dt><dd>{sun.sunrise === null ? 'Doesn’t rise' : clock(sun.sunrise, zone)}</dd></div>
          </dl>
          <p className="muted">{longDate(night.date)}, evening to next morning.</p>
        </section>
      </div>
    </>
  )
}
