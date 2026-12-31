import { useMemo, type ReactNode } from 'react'
import { completeNight, type DarkNight } from '../engine'
import type { Place } from '../places/place'
import type { NightScore } from '../scoring/week'
import { OUTVOTED, noHoursText, reasonFor } from './answer'
import { clock, clockChange, longDate, percent } from './format'
import { HourTable } from './HourTable'
import { Maths } from './Maths'
import { MoonDisc } from './MoonDisc'
import { NightTimeline } from './NightTimeline'
import { RATING_WORDS } from './ratings'
import type { Section } from './sections'
import { summarise } from './summary'
import { Term } from './Term'
import { useNightTime } from './useNightTime'
import { WhatToSee } from './WhatToSee'

interface Props {
  dark: DarkNight
  place: Place
  now: number
  scored: NightScore | null
  section: Section
  onOpen: (section: Section) => void
  /** Buttons for sharing this night, if it has hours worth sharing. */
  share: ReactNode
}

/** One night in full, across the sections about it: hour by hour, what to see and the sky map. */
export function NightDetail({ dark, place, now, scored, section, onOpen, share }: Props) {
  const night = useMemo(() => completeNight(dark, place), [dark, place])
  const { zone } = place
  const { moon, sun } = night
  const sky = summarise(night, zone)
  const forecast = scored?.hasForecast ? scored : null
  const time = useNightTime(night, now, forecast?.best?.start)
  const change = clockChange(night, zone)

  return (
    <>
      <div hidden={section !== 'hours'}>
        {share}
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

        <NightTimeline night={night} place={place} time={time} scored={forecast} />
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
          <section aria-label="The Moon">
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
          </section>
          <section aria-label="The Sun">
            <h3>The Sun</h3>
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
        <Maths night={night} place={place} ms={time.ms} hours={forecast?.hours ?? []} />
      </div>

      <WhatToSee night={night} place={place} time={time} forecast={forecast} section={section} onOpen={onOpen} />
    </>
  )
}
