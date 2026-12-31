import { useEffect, useMemo, useState } from 'react'
import { describeDarkness, fromLocal } from '../engine'
import type { Place } from '../places/place'
import { comingNights, scoreWeek, type Week } from '../scoring/week'
import { useForecast, type ForecastState, type Problem } from '../weather/useForecast'
import { ago, answerFor, confidenceText } from './answer'
import { addDays, longDate } from './format'
import { ComparePlaces } from './ComparePlaces'
import { HowScored } from './HowScored'
import { NightDetail } from './NightDetail'
import { NightList } from './NightList'
import { ScoreGauge } from './ScoreGauge'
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

function Hero({ week, state, zone, now }: { week: Week | null; state: ForecastState; zone: string; now: number }) {
  if (!week) {
    return state.problem ? (
      <>
        <h1>No cloud forecast</h1>
        <p className="detail">
          We can’t pick a best night without one. Darkness, the Moon and planets are worked out on your device, so they’re
          still right below.
        </p>
        <Freshness state={state} now={now} />
      </>
    ) : (
      <>
        <h1 className="is-loading">Checking the next seven nights…</h1>
        <p className="detail">Getting the cloud forecast. The sky details below are ready now.</p>
      </>
    )
  }
  const { best } = week
  const { headline, detail } = answerFor(week, zone, now)
  return (
    <>
      <h1>{headline}</h1>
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
    </>
  )
}

interface Props {
  place: Place
  isExample: boolean
  now: number
  /** Tells screen readers about a new answer. */
  onAnswer: (text: string) => void
  /** Places to compare with this one. */
  others: Place[]
  onOthers: (others: Place[]) => void
  onMakeMain: (place: Place) => void
}

export function PlaceView({ place, isExample, now, onAnswer, others, onOthers, onMakeMain }: Props) {
  const { zone } = place
  const state = useForecast(place)
  const { forecast } = state
  const [date, setDate] = useState<string | null>(null)

  const nights = useMemo(() => comingNights(now, place, zone), [now, place, zone])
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

  const headline = week && answerFor(week, zone, now).headline
  const failed = !week && state.problem !== null
  useEffect(() => {
    if (headline) onAnswer(`${place.name}: ${headline}`)
    else if (failed) onAnswer(`${place.name}: no cloud forecast available`)
  }, [headline, failed, place.name, onAnswer])

  const move = (days: number) => setDate(addDays(shown, days))
  const isBest = week?.worthGoing && week.best?.night.date === shown
  const tonight = nights[0]!.date

  return (
    <>
      <section className="answer" aria-label="Best night">
        <p className="where">
          <strong>{place.name}</strong> {place.region}
          {isExample && <span className="tag">Example place</span>}
        </p>
        <Hero week={week} state={state} zone={zone} now={now} />
      </section>

      {week && <NightList week={week} zone={zone} now={now} selected={shown} onSelect={setDate} />}
      {week && <HowScored />}

      <ComparePlaces
        main={place} mainWeek={{ ...state, week }} others={others} date={shown} isComing={coming !== undefined}
        tonight={tonight} now={now} onDate={setDate} onOthers={onOthers} onMakeMain={onMakeMain}
      />

      <section className="night" aria-labelledby="night-title">
        <div className="night-picker">
          <h2 id="night-title">
            {longDate(night.date)}
            <span>
              {isBest ? 'The best night' : shown === tonight ? 'Tonight' : 'Evening to next morning'}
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
        <NightDetail key={night.date} dark={night} place={place} now={now} scored={scored} />
      </section>
    </>
  )
}
