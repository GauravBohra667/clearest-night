import { useState, type ReactNode } from 'react'
import { BODIES, compassPoint, working, type Body, type Night } from '../engine'
import type { Place } from '../places/place'
import type { HourScore } from '../scoring/week'
import { clock } from './format'

const minus = (text: string) => text.replace('-', '−')
const number = (value: number, places: number) => minus(value.toFixed(places))
const degrees = (value: number, places = 3) => `${number(value, places)}°`

function Step({ title, children, sum }: { title: string; children: ReactNode; sum: ReactNode }) {
  return (
    <li>
      <h4>{title}</h4>
      <p>{children}</p>
      <p className="sum">{sum}</p>
    </li>
  )
}

function PositionSteps({ body, place, ms }: { body: Body; place: Place; ms: number }) {
  const w = working(body, place, ms)
  const the = body === 'Sun' || body === 'Moon' ? `the ${body}` : body
  const seen = w.altitude + w.refraction
  return (
    <ol className="working">
      <Step title="Count the days" sum={<>Julian date = {number(w.julianDate, 5)}</>}>
        Astronomers number days in one long count, so there are no months or time zones to trip over. The Earth’s spin has
        also drifted {number(w.deltaT, 1)} seconds from steady clock time, which is added for the Sun, Moon and planets.
      </Step>
      {w.kepler && (
        <Step
          title={`Find ${body} on its orbit`}
          sum={
            <>
              M = E − e sin E, with M = {degrees(w.kepler.meanAnomaly, 4)} and e = {number(w.kepler.eccentricity, 5)}
              <br />
              Guesses for E: {w.kepler.guesses.slice(0, 4).map((g) => degrees(g, 6)).join(' → ')}
            </>
          }
        >
          Planets speed up near the Sun, so finding one means solving Kepler’s equation. It has no direct answer, so we guess
          and improve the guess (Newton’s method) until it stops changing. {body} is {number(w.kepler.distanceAu, 3)} times the
          Sun’s distance from us, and we use where it was when its light set off.
        </Step>
      )}
      <Step
        title="Place it against the stars"
        sum={<>Right ascension = {degrees(w.position.ra)}, declination = {degrees(w.position.dec)}</>}
      >
        These are like longitude and latitude, but on the sky.
        {w.parallax !== null && ` The Moon is so close that seeing it from where you are, not the Earth’s centre, moves it by ${degrees(Math.abs(w.parallax), 2)}.`}
      </Step>
      <Step
        title="See how far the Earth has turned"
        sum={
          <>
            Sidereal time = {degrees(w.greenwich)} {place.longitude < 0 ? '−' : '+'} {degrees(Math.abs(place.longitude), 2)} (your longitude) → {degrees(w.local)}
            <br />
            Hour angle = {degrees(w.local)} − {degrees(w.position.ra)} → {degrees(w.hourAngle)}
          </>
        }
      >
        Sidereal time says which part of the sky is overhead. The hour angle is how far {the} is past its highest point, or
        before it if the number is negative.
      </Step>
      <Step
        title="Turn that into a height and direction"
        sum={
          <>
            sin(height) = sin({degrees(place.latitude, 2)}) × sin({degrees(w.position.dec, 2)}) + cos({degrees(place.latitude, 2)}) ×
            cos({degrees(w.position.dec, 2)}) × cos({degrees(w.hourAngle, 2)})
            <br />
            Height = {degrees(w.altitude)}, direction = {degrees(w.azimuth, 1)} ({compassPoint(w.azimuth)})
          </>
        }
      >
        This uses your latitude. Negative heights are below the horizon.
      </Step>
      {w.altitude > -1 && (
        <Step title="Allow for the air" sum={<>{degrees(w.altitude)} + {degrees(w.refraction)} = {degrees(seen)}</>}>
          Air bends light, so things look slightly higher than they are, most of all near the horizon.
        </Step>
      )}
    </ol>
  )
}

const FACTORS = [['cloud', 'cloud'], ['darkness', 'darkness'], ['moon', 'moonlight'], ['humidity', 'humidity'], ['wind', 'wind']] as const

function ScoreSum({ hour, zone }: { hour: HourScore; zone: string }) {
  if (!hour.factors || hour.score === null || !hour.weather) return null
  const { factors } = hour
  return (
    <div className="working-score">
      <h3>The score from {clock(hour.start, zone)} to {clock(hour.end, zone)}</h3>
      <p>
        {Math.round(hour.weather.cloud)}% cloud, the Sun at {degrees(hour.sunAltitude, 1)} and the Moon at {degrees(hour.moonAltitude, 1)} each
        become a number from 0 to 1. Multiplying them means one bad thing can’t be hidden.
      </p>
      <p className="sum">
        100 × {FACTORS.map(([key, name]) => `${factors[key].toFixed(3)} (${name})`).join(' × ')} = {hour.score.toFixed(1)}
      </p>
    </div>
  )
}

/** The working behind the numbers, for the moment on the time slider. */
export function Maths({ night, place, ms, hours }: { night: Night; place: Place; ms: number; hours: HourScore[] }) {
  const [open, setOpen] = useState(false)
  const [body, setBody] = useState<Body>(() => {
    // Start with something that's in the sky at this moment, if anything is.
    return night.planets.find((p) => p.window && p.window.start <= ms && p.window.end >= ms)?.name ?? 'Moon'
  })
  const hour = hours.find((h) => h.start <= ms && h.end > ms)
  return (
    <details className="more maths" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>Show the maths</summary>
      {open && (
        <div className="prose">
          <p>
            These are the real numbers behind this page for {place.name} at {clock(ms, place.zone)}, the time on the sliders above.
          </p>
          <label className="maths-body">
            <span>Work out where to find</span>
            <select value={body} onChange={({ target }) => setBody(target.value as Body)}>
              {BODIES.map((name) => <option key={name} value={name}>{name === 'Sun' || name === 'Moon' ? `The ${name}` : name}</option>)}
            </select>
          </label>
          <PositionSteps body={body} place={place} ms={ms} />
          {hour && <ScoreSum hour={hour} zone={place.zone} />}
        </div>
      )}
    </details>
  )
}
