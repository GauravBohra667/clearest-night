import { useEffect, useMemo, useState } from 'react'
import { describeNight, fromLocal, isValidZone, upcomingNight, type PlanetNight } from '../engine'
import { EXAMPLE_PLACE, loadPlace, savePlace, type Place } from '../places/place'
import { addDays, brightnessInWords, clock, clockChange, heightInWords, longDate, percent } from './format'
import { MoonDisc } from './MoonDisc'
import { NightTimeline } from './NightTimeline'
import { PlaceSearch } from './PlaceSearch'
import { summarise } from './summary'
import { Term } from './Term'
import { UpdateNotice } from './UpdateNotice'

/** Orbital elements used by the engine are valid to 2050. */
const FIRST_DATE = '2000-01-01'
const LAST_DATE = '2049-12-31'

function useNow(): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const update = () => setNow(Date.now())
    const timer = setInterval(update, 60_000)
    document.addEventListener('visibilitychange', update)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', update)
    }
  }, [])
  return now
}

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

export function App() {
  const now = useNow()
  const [saved] = useState(() => loadPlace(isValidZone))
  const [place, setPlace] = useState<Place>(saved ?? EXAMPLE_PLACE)
  const [isExample, setIsExample] = useState(saved === null)
  const [date, setDate] = useState<string | null>(null)

  const tonight = useMemo(() => upcomingNight(now, place, place.zone), [now, place])
  const night = useMemo(() => {
    if (date === null || date === tonight.date) return tonight
    const [y, m, d] = date.split('-').map(Number) as [number, number, number]
    return describeNight(fromLocal(y, m, d, 20, 0, place.zone), place, place.zone)
  }, [date, tonight, place])

  const isTonight = night.date === tonight.date
  const { zone } = place
  const { headline, detail } = summarise(night, zone)
  const { moon, sun } = night
  const visible = night.planets
    .filter((p) => p.window)
    .sort((a, b) => a.window!.start - b.window!.start)
  const hidden = night.planets.filter((p) => !p.window).map((p) => p.name)
  const change = clockChange(night, zone)

  function choosePlace(next: Place) {
    setPlace(next)
    setIsExample(false)
    savePlace(next)
  }
  const move = (days: number) => setDate(addDays(night.date, days))

  return (
    <>
      <header className="top">
        <p className="brand">
          <svg viewBox="0 0 32 32" aria-hidden="true">
            <path d="M3 25a13 13 0 0 1 26 0" />
            <path className="brand-star" d="M16 4l1.7 5.3L23 11l-5.3 1.7L16 18l-1.7-5.3L9 11l5.3-1.7z" />
          </svg>
          Clearest Night
        </p>
        <PlaceSearch onChoose={choosePlace} />
      </header>

      <main>
        <section className="answer" aria-live="polite">
          <p className="where">
            <strong>{place.name}</strong> {place.region}
            {isExample && <span className="tag">Example place</span>}
          </p>
          <h1>{headline}</h1>
          <p className="detail">{detail}</p>
          <div className="moon">
            <MoonDisc illuminated={moon.illuminated} waxing={moon.waxing} southern={place.latitude < 0} />
            <p>
              <strong>{moon.name}</strong>
              <span>{percent(moon.illuminated)} lit</span>
            </p>
          </div>
          <p className="caution">
            Clouds aren’t included yet. Check a weather forecast before you go out; this app will do that for you soon.
          </p>
        </section>

        <div className="night-picker" role="group" aria-label="Choose a night">
          <button type="button" className="button" onClick={() => move(-1)} disabled={night.date <= FIRST_DATE}>
            <span aria-hidden="true">←</span> Earlier
          </button>
          <p>
            <strong>{isTonight ? 'Tonight' : longDate(night.date)}</strong>
            <span>{isTonight ? longDate(night.date) : 'evening to next morning'}</span>
          </p>
          <button type="button" className="button" onClick={() => move(1)} disabled={night.date >= LAST_DATE}>
            Later <span aria-hidden="true">→</span>
          </button>
          <label>
            <span>Pick a date</span>
            <input
              type="date" value={night.date} min={FIRST_DATE} max={LAST_DATE}
              onChange={({ target }) => {
                if (target.value >= FIRST_DATE && target.value <= LAST_DATE) setDate(target.value)
              }}
            />
          </label>
          {!isTonight && (
            <button type="button" className="link" onClick={() => setDate(null)}>Back to tonight</button>
          )}
        </div>

        <NightTimeline key={`${night.date}${place.latitude}${place.longitude}`} night={night} place={place} now={now} />
        {change !== 0 && (
          <p className="note">
            The clocks go {change > 0 ? 'forward' : 'back'} by {Math.abs(change) === 60 ? 'an hour' : `${Math.abs(change)} minutes`} during
            this night. All times are what a local clock will show.
          </p>
        )}

        <div className="columns">
          <section aria-labelledby="planets-title">
            <h2 id="planets-title">Planets you can see</h2>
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

          <section aria-labelledby="moon-title">
            <h2 id="moon-title">The Moon</h2>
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
            <h2 className="sun-title">The Sun</h2>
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
          </section>
        </div>

        <p className="warning">
          <strong>Never look at the Sun</strong> through binoculars or a telescope, even when it’s low. It can blind you
          instantly.
        </p>
      </main>

      <footer>
        <p>
          Times are local to {place.name === 'My location' ? 'your location' : place.name} and assume a flat horizon.
          Hills, trees and street lights aren’t counted.
        </p>
        <p>
          <strong>Your privacy:</strong> everything on this page is worked out on your device. The only thing sent is the
          text you type in the search box, which goes to{' '}
          <a href="https://open-meteo.com/en/terms">Open-Meteo</a>. Your place is saved on this device, rounded to about
          1 km. No accounts, adverts or tracking.
        </p>
        <p>
          Place search by <a href="https://open-meteo.com/">Open-Meteo.com</a> using{' '}
          <a href="https://www.geonames.org/">GeoNames</a> data (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>).
          Planet orbits from <a href="https://ssd.jpl.nasa.gov/planets/approx_pos.html">NASA JPL</a>.
          Made by <a href="https://github.com/GauravBohra667">Gaurav Bohra</a>.
        </p>
      </footer>
      <UpdateNotice />
    </>
  )
}
