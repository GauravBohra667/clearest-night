import { useEffect, useMemo, useState, type RefObject } from 'react'
import { MOST_PLACES } from '../places/compared'
import { darkPlacesFrom } from '../places/darkSky'
import { placeKey, type Place } from '../places/place'
import { betterElsewhen, rankPlaces } from '../scoring/compare'
import { comingNights, scoreWeek, type NightScore, type Week } from '../scoring/week'
import { saveSkyLevel } from '../sky/saved'
import type { SkyLevel } from '../sky/limits'
import { useForecast, type ForecastState } from '../weather/useForecast'
import { ago, cloudWords, dayName, hoursText, noHoursText } from './answer'
import { comparisonAnswer, verdict, type PlaceNight } from './comparison'
import { PlaceSearch } from './PlaceSearch'
import { RATING_WORDS } from './ratings'
import { distance } from './units'
import { LEVELS, useSkyChoices, type SkyChoice } from './useSkyLevel'

/** What a place's column needs to know about its weather. */
export interface PlaceWeek extends ForecastState {
  week: Week | null
}

/** Fetches and scores one place, and passes the result up. Shows nothing. */
function PlaceForecast({ place, now, onChange }: { place: Place; now: number; onChange: (key: string, state: PlaceWeek) => void }) {
  const { forecast, loading, problem, refresh } = useForecast(place)
  const week = useMemo(
    () => forecast && scoreWeek(comingNights(now, place, place.zone), place, forecast, now),
    [forecast, now, place],
  )
  useEffect(
    () => onChange(placeKey(place), { forecast, week, loading, problem, refresh }),
    [place, forecast, week, loading, problem, refresh, onChange],
  )
  return null
}

interface ColumnProps {
  place: Place
  isMain: boolean
  isBest: boolean
  state: PlaceWeek | undefined
  night: NightScore | null
  sky: SkyChoice
  verdictText: string
  now: number
  onRemove: () => void
  onMakeMain: () => void
}

function Column({ place, isMain, isBest, state, night, sky, verdictText, now, onRemove, onMakeMain }: ColumnProps) {
  const { zone } = place
  const best = night?.best
  const elsewhen = state?.week?.worthGoing && state.week.best !== night ? state.week.best : null
  const waiting = !state || (state.loading && !state.forecast)
  return (
    <li className={isBest ? 'is-best' : undefined}>
      <div className="compare-name">
        <h3>{place.name}</h3>
        <p className="muted">{place.region}</p>
        {isBest && <p className="tag">Best choice</p>}
      </div>
      <p className="compare-verdict">{isMain ? 'Your place' : waiting ? 'Checking the forecast…' : verdictText}</p>
      <div className="compare-weather">
        {night?.hasForecast && (
          <>
            <p className="compare-score">
              <span className="meter" aria-hidden="true">
                <span className={isBest ? 'meter-best' : undefined} style={{ width: `${night.score}%` }} />
              </span>
              <span><strong>{night.score}</strong> out of 100, {RATING_WORDS[night.rating].toLowerCase()}</span>
            </p>
            <p>{best ? hoursText(best, zone, now) : noHoursText(night)}</p>
            {best && <p>{cloudWords(best.cloud).replace(/^./, (c) => c.toUpperCase())} ({Math.round(best.cloud)}%)</p>}
            <p className="muted">{night.confidence.level.replace(/^./, (c) => c.toUpperCase())} confidence</p>
          </>
        )}
        {elsewhen && (
          <p className="muted">
            Its best night is {dayName(elsewhen).replace('Tonight', 'tonight')} ({elsewhen.score}).
          </p>
        )}
        {state?.problem && (
          <p>
            {state.forecast ? `Saved forecast from ${ago(Math.max(0, now - state.forecast.fetchedAt))}.` : 'The forecast didn’t load.'}{' '}
            <button type="button" className="link" onClick={state.refresh} disabled={state.loading} aria-label={`Try again for ${place.name}`}>
              {state.loading ? 'Updating…' : 'Try again'}
            </button>
          </p>
        )}
      </div>
      <label className="compare-sky">
        <span>How dark is it?</span>
        <select
          value={sky.level} aria-label={`How dark is ${place.name}?`}
          onChange={({ target }) => saveSkyLevel(placeKey(place), target.value as SkyLevel)}
        >
          {LEVELS.map(({ level, name }) => <option key={level} value={level}>{name}</option>)}
        </select>
        <small>{LEVELS.find((l) => l.level === sky.level)!.hint}. {sky.chosen ? 'Your choice.' : 'Our assumption.'}</small>
      </label>
      {!isMain && (
        <p className="compare-actions">
          <button type="button" className="link" onClick={onMakeMain} aria-label={`See more about ${place.name}`}>See more</button>
          <button type="button" className="link" onClick={onRemove} aria-label={`Remove ${place.name}`}>Remove</button>
        </p>
      )}
    </li>
  )
}

function DarkPlaces({ main, taken, full, onAdd }: { main: Place; taken: Set<string>; full: boolean; onAdd: (place: Place) => void }) {
  const list = useMemo(() => darkPlacesFrom(main), [main])
  return (
    <details className="more">
      <summary>Pick a UK dark sky place</summary>
      <div className="prose">
        <p>
          These {list.length} areas hold an official dark sky award. This isn’t every one in the UK, only those we could confirm
          on the linked pages. Distances are straight lines from {main.name}, so check your route and where you’re allowed to go.
        </p>
      </div>
      <ul className="dark-places">
        {list.map(({ place, km }) => {
          const added = taken.has(placeKey(place))
          return (
            <li key={place.name}>
              <div>
                <h3>{place.name}</h3>
                <p className="muted">
                  {distance(km)} away. {place.region}. {place.note && `${place.note} `}<a href={place.source} aria-label={`Source for ${place.name}`}>Source</a>
                </p>
              </div>
              <button
                type="button" className="button" disabled={added || full} onClick={() => onAdd(place)}
                aria-label={added ? `${place.name} added` : `Add ${place.name}`}
              >
                {added ? 'Added' : 'Add'}
              </button>
            </li>
          )
        })}
      </ul>
    </details>
  )
}

function HowCompared() {
  return (
    <details className="more">
      <summary>How we compare places</summary>
      <div className="prose">
        <p>
          The score out of 100 covers cloud, twilight, the Moon, damp and wind, but not how dark the place is. So the best choice
          also counts the sky you picked for each place.
        </p>
        <ul>
          <li>A place scoring 50 or more always beats one that doesn’t. A dark sky is no use under cloud.</li>
          <li>
            Among places worth going to, we work out the faintest star you could see overhead in each place’s best hours. Going from a town to
            the countryside is worth up to 30 points. Moonlight shrinks that, because it brightens every sky.
          </li>
          <li>If another place wins by fewer than 8 points, we suggest sticking with yours.</li>
        </ul>
        <p>
          How dark each place is comes from you, or from an assumption we label. We assume countryside for the official dark sky
          places and a town for everywhere else. Nothing here is a measurement. The points are our judgement.
        </p>
      </div>
    </details>
  )
}

interface Props {
  main: Place
  mainWeek: PlaceWeek
  others: Place[]
  /** The evening being compared, and null if it's outside the forecast. */
  date: string
  isComing: boolean
  tonight: string
  now: number
  onDate: (date: string) => void
  onOthers: (others: Place[]) => void
  onMakeMain: (place: Place) => void
  /** The section's title, to return to when a place is removed. */
  title: RefObject<HTMLHeadingElement | null>
}

export function ComparePlaces({ title, main, mainWeek, others, date, isComing, tonight, now, onDate, onOthers, onMakeMain }: Props) {
  const [weeks, setWeeks] = useState<Record<string, PlaceWeek>>({})
  const [notice, setNotice] = useState('')
  // Stable, so a finished forecast is reported once.
  const [report] = useState(() => (key: string, state: PlaceWeek) => setWeeks((all) => ({ ...all, [key]: state })))

  const places = [main, ...others]
  const keys = places.map(placeKey)
  const skies = useSkyChoices(keys)
  const states = places.map((_, i) => (i === 0 ? mainWeek : weeks[keys[i]!]))
  const nights = states.map((s) => s?.week?.nights.find((n) => n.night.date === date) ?? null)
  const ranking = rankPlaces(places.map((observer, i) => ({ observer, night: nights[i]!, sky: skies[i]!.level })))
  const compared: PlaceNight[] = places.map(({ name }, i) => ({ name, night: nights[i]!, sky: skies[i]!.level, judged: ranking.judged[i]! }))
  const waiting = states.filter((s) => !s || (s.loading && !s.forecast)).length

  const day = nights.find((n) => n !== null)
  const when = date === tonight ? 'tonight' : day ? `on ${dayName(day)}` : 'on this night'
  const winner = ranking.stay ? 0 : ranking.best
  const crowned = others.length > 0 && winner !== null && ranking.judged[winner]!.worthGoing ? winner : null
  const later = waiting > 0 || others.length === 0 ? null : betterElsewhen(
    winner === null ? null : ranking.judged[winner]!,
    places.map((observer, i) => ({ observer, sky: skies[i]!.level, nights: states[i]?.week?.nights ?? [] })),
  )
  const full = places.length >= MOST_PLACES
  const zones = new Set(places.map((p) => p.zone))

  function add(place: Place) {
    if (keys.includes(placeKey(place))) return setNotice(`${place.name} is already here.`)
    const { name, region, latitude, longitude, zone } = place
    onOthers([...others, { name, region, latitude, longitude, zone }])
    setNotice(`${name} added.`)
  }

  function remove(place: Place) {
    onOthers(others.filter((p) => p !== place))
    setNotice(`${place.name} removed.`)
    title.current?.focus()
  }

  const answer = !isComing
    ? 'The forecast only covers the next seven nights. Pick one of those to compare places.'
    : others.length === 0
      ? `Add up to four places to see if somewhere else is clearer or darker ${when}.`
      : waiting > 0
        ? 'Checking the forecasts…'
        : comparisonAnswer(compared, ranking, when)

  return (
    <section className="compare" aria-label="Compare places">
      {others.map((place) => <PlaceForecast key={placeKey(place)} place={place} now={now} onChange={report} />)}
      <p className="compare-answer" aria-live="polite">{answer}</p>
      {isComing && later && (
        <p className="compare-later">
          Better still this week: <strong>{places[later.place]!.name}</strong> {later.night.nightsAhead === 0 ? 'tonight' : `on ${dayName(later.night)}`}, scoring{' '}
          {later.night.score}.{' '}
          <button type="button" className="link" onClick={() => onDate(later.night.night.date)}>Compare that night</button>
        </p>
      )}
      {isComing && others.length > 0 && (
        <>
          <ul className="compare-columns">
            {places.map((place, i) => (
              <Column
                key={keys[i]} place={place} isMain={i === 0} isBest={waiting === 0 && i === crowned} state={states[i]} night={nights[i]!}
                sky={skies[i]!} verdictText={verdict(compared[0]!, compared[i]!)} now={now}
                onRemove={() => remove(place)} onMakeMain={() => onMakeMain(place)}
              />
            ))}
          </ul>
          <p className="source">
            {zones.size > 1 && 'Times are local to each place. '}Weather data by <a href="https://open-meteo.com/">Open-Meteo.com</a>
          </p>
        </>
      )}
      {full ? (
        <p className="muted compare-add">That’s five places, the most you can compare. Remove one to add another.</p>
      ) : (
        <div className="compare-add"><PlaceSearch label="Add a place to compare" locateLabel="Add my location" onChoose={add} /></div>
      )}
      <p className="visually-hidden" aria-live="polite">{notice}</p>
      <DarkPlaces main={main} taken={new Set(keys)} full={full} onAdd={add} />
      {others.length > 0 && <HowCompared />}
    </section>
  )
}
