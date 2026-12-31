import { useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { describeDarkness, fromLocal } from '../engine'
import type { Place } from '../places/place'
import { comingNights, scoreWeek, type Week } from '../scoring/week'
import { useForecast, type ForecastState, type Problem } from '../weather/useForecast'
import { ago, answerFor, confidenceText } from './answer'
import { addDays, longDate, shortDate, weekday } from './format'
import { ComparePlaces } from './ComparePlaces'
import { HowScored } from './HowScored'
import { NightDetail } from './NightDetail'
import { NightList } from './NightList'
import { PixelSky } from './PixelSky'
import { ScoreGauge } from './ScoreGauge'
import type { Section } from './sections'
import { ShareNight } from './ShareNight'
import { Term } from './Term'

/** Orbital elements used by the engine are valid to 2050. */
const FIRST_DATE = '2000-01-01'
const LAST_DATE = '2049-12-31'

const PROBLEM_WORDS: Record<Problem, string> = {
  offline: 'You’re offline.',
  busy: 'The weather service is busy. Try again in a few minutes.',
  failed: 'The weather service isn’t responding.',
}

function Freshness({ state: { forecast, loading, problem, refresh }, now }: { state: ForecastState; now: number }) {
  return (
    <div className={problem ? 'freshness has-problem' : 'freshness'}>
      <p>
        {problem && <strong>{PROBLEM_WORDS[problem]} </strong>}
        {forecast && `${problem ? 'Showing the last forecast. ' : ''}Last updated ${ago(Math.max(0, now - forecast.fetchedAt))}. `}
        {forecast && <>Weather data by <a href="https://open-meteo.com/">Open-Meteo.com</a></>}
      </p>
      {(problem || loading) && (
        <button type="button" className="link" onClick={refresh} disabled={loading}>
          {loading ? 'Updating…' : 'Try again'}
        </button>
      )}
    </div>
  )
}

function Hero({ week, state, place, now }: { week: Week | null; state: ForecastState; place: Place; now: number }) {
  const { zone } = place
  if (!week) {
    return state.problem ? (
      <>
        <h1>No cloud forecast</h1>
        <p className="detail">
          We can’t pick a best night without one. Darkness, the Moon and planets are worked out on your device, so the
          other sections still work.
        </p>
        <Freshness state={state} now={now} />
      </>
    ) : (
      <>
        <h1 className="is-loading">Checking the next seven nights…</h1>
        <p className="detail">Getting the cloud forecast. The other sections are ready now.</p>
      </>
    )
  }
  const { best } = week
  const { headline, detail } = answerFor(week, zone, now)
  // Pick out the times, as in "Friday night, 20:00 to 22:00".
  const [, day = headline, times] = /^(.*, )(\d.*)$/.exec(headline) ?? []
  return (
    <>
      <h1>{day}{times && <span>{times}</span>}</h1>
      {best && <ScoreGauge score={best.score} rating={best.rating} />}
      <p className="detail">{detail}</p>
      {best && (
        <p className="confidence">
          <Term meaning="How far to trust this. We compare 51 runs of the same weather model, each started slightly differently. If they agree, the forecast is steadier. We’re more cautious about later nights.">
            {best.confidence.level === 'high' ? 'High' : best.confidence.level === 'medium' ? 'Medium' : 'Low'} confidence
          </Term>
          . {confidenceText(best.confidence, best.nightsAhead, week.worthGoing)}
        </p>
      )}
      <Freshness state={state} now={now} />
      {best?.best && <ShareNight entry={{ ...best, best: best.best }} place={place} fetchedAt={state.forecast!.fetchedAt} />}
    </>
  )
}

/** Where the place came from: a first visit, someone's link, or the reader. */
export type Origin = 'example' | 'shared' | 'own'

interface Props {
  place: Place
  origin: Origin
  /** The night a shared link asked for. */
  sharedNight: string | null
  /** Save a shared place as the reader's own. */
  onKeep: () => void
  now: number
  /** Tells screen readers about a new answer. */
  onAnswer: (text: string) => void
  /** Places to compare with this one. */
  others: Place[]
  onOthers: (others: Place[]) => void
  onMakeMain: (place: Place) => void
  /** The part of the app on screen. */
  section: Section
  onOpen: (section: Section) => void
}

const TITLES: Record<Exclude<Section, 'best'>, string> = {
  hours: 'Hour by hour', look: 'What to see', map: 'Sky map', compare: 'Compare places',
}

export function PlaceView({ place, origin, sharedNight, onKeep, now, onAnswer, others, onOthers, onMakeMain, section, onOpen }: Props) {
  const { zone } = place
  const state = useForecast(place)
  const { forecast } = state
  const nights = useMemo(() => comingNights(now, place, zone), [now, place, zone])
  const tonight = nights[0]!.date
  const sharedIsOver = sharedNight !== null && sharedNight < tonight
  const [date, setDate] = useState(sharedNight !== null && sharedNight >= tonight && sharedNight <= LAST_DATE ? sharedNight : null)
  const week = useMemo(() => {
    const result = forecast && scoreWeek(nights, place, forecast, now)
    // A saved forecast that ended before tonight is no use to anyone.
    return result && result.nights.some((n) => n.hasForecast) ? result : null
  }, [nights, place, forecast, now])

  const shown = date ?? week?.best?.night.date ?? nights[0]!.date
  const coming = nights.find((n) => n.date === shown)
  const night = useMemo(() => {
    if (coming) return coming
    const [y, m, d] = shown.split('-').map(Number) as [number, number, number]
    return describeDarkness(fromLocal(y, m, d, 20, 0, zone), place, zone)
  }, [coming, shown, place, zone])
  const scored = week?.nights.find((n) => n.night.date === shown) ?? null

  const title = useRef<HTMLHeadingElement>(null)
  const headline = week && answerFor(week, zone, now).headline
  const failed = !week && state.problem !== null
  useEffect(() => {
    if (headline) onAnswer(`${place.name}: ${headline}`)
    else if (failed) onAnswer(`${place.name}: no cloud forecast available`)
  }, [headline, failed, place.name, onAnswer])

  function openNight(next: string) {
    // Show the section first, so its title is there to move to.
    flushSync(() => {
      setDate(next)
      onOpen('hours')
    })
    title.current?.focus({ preventScroll: true })
  }

  const move = (days: number) => setDate(addDays(shown, days))
  const isBest = week?.worthGoing && week.best?.night.date === shown
  const other = scored?.best && scored !== week?.best ? { ...scored, best: scored.best } : null

  return (
    <>
      <div hidden={section !== 'best'}>
        <section className="answer" aria-label="Best night">
          <PixelSky cloud={week?.best?.best?.cloud ?? 0} />
          <p className="where">
            <strong>{place.name}</strong> {place.region}
            {origin === 'example' && <span className="tag">Example place</span>}
            {origin === 'shared' && <span className="tag">From a shared link</span>}
          </p>
          {origin === 'shared' && (
            <p className="shared-note">
              {sharedIsOver && 'The night in this link has passed, so here’s the coming week. '}
              {sharedNight !== null && !sharedIsOver && (
                <>You were sent {weekday(sharedNight)} {shortDate(sharedNight)}. <button type="button" className="link" onClick={() => openNight(sharedNight)}>See that night</button>{' '}</>
              )}
              <button type="button" className="link" onClick={onKeep}>Save as my place</button>
            </p>
          )}
          <Hero week={week} state={state} place={place} now={now} />
        </section>

        {week && <NightList week={week} zone={zone} now={now} selected={shown} onSelect={openNight} />}
        {week && <HowScored />}
      </div>

      {section !== 'best' && (
        <>
          <h1 className="section-title" ref={title} tabIndex={-1}>{TITLES[section]}</h1>
          <div className="night-picker">
            <h2>
              {longDate(night.date)}
              <span>
                {place.name} · {isBest ? 'The best night' : shown === tonight ? 'Tonight' : 'Evening to next morning'}
              </span>
            </h2>
            <div className="night-controls">
              <button type="button" className="button" onClick={() => move(-1)} disabled={shown <= FIRST_DATE}>
                <span aria-hidden="true">←</span> Earlier
              </button>
              <button type="button" className="button" onClick={() => move(1)} disabled={shown >= LAST_DATE}>
                Later <span aria-hidden="true">→</span>
              </button>
              <label>
                <span>Pick a date</span>
                <input
                  type="date" value={shown} min={FIRST_DATE} max={LAST_DATE}
                  onChange={({ target }) => {
                    if (target.value >= FIRST_DATE && target.value <= LAST_DATE) setDate(target.value)
                  }}
                />
              </label>
            </div>
          </div>
        </>
      )}

      {/* The sections stay loaded while hidden, so choices made in one are still there later. */}
      <div hidden={section !== 'compare'}>
        <ComparePlaces
          main={place} mainWeek={{ ...state, week }} others={others} date={shown} isComing={coming !== undefined} title={title}
          tonight={tonight} now={now} onDate={setDate} onOthers={onOthers} onMakeMain={onMakeMain}
        />
      </div>
      <NightDetail
        key={night.date} dark={night} place={place} now={now} scored={scored} section={section} onOpen={onOpen}
        share={other && <ShareNight entry={other} place={place} fetchedAt={forecast!.fetchedAt} />}
      />
    </>
  )
}
