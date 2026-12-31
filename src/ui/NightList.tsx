import type { Week } from '../scoring/week'
import { dayName, hoursText, noHoursText } from './answer'
import { shortDate } from './format'
import { RATING_WORDS } from './ratings'

interface Props {
  week: Week
  zone: string
  now: number
  selected: string
  onSelect: (date: string) => void
}

/** The seven nights, best first. */
export function NightList({ week, zone, now, selected, onSelect }: Props) {
  return (
    <section className="ranking" aria-labelledby="ranking-title">
      <h2 id="ranking-title">The next seven nights, best first</h2>
      <p className="muted">Pick a night to see it hour by hour.</p>
      <ol>
        {week.ranked.map((entry, i) => {
          const { night, best, score, rating, confidence, hasForecast } = entry
          const isBest = entry === week.best && week.worthGoing
          return (
            <li key={night.date}>
              <button type="button" aria-pressed={night.date === selected} onClick={() => onSelect(night.date)}>
                <span className="rank" aria-hidden="true">{i + 1}</span>
                <span className="rank-day">
                  <strong>{dayName(entry)}</strong> <span>{shortDate(night.date)}</span>
                </span>
                <span className="rank-hours">
                  {best ? hoursText(best, zone, now) : noHoursText(entry)}
                </span>
                {hasForecast && (
                  <>
                    <span className="rank-score">
                      <span className="meter" aria-hidden="true">
                        <span className={isBest ? 'meter-best' : undefined} style={{ width: `${score}%` }} />
                      </span>
                      <span><strong>{score}</strong> {RATING_WORDS[rating]}</span>
                    </span>
                    <span className="rank-confidence">{confidence.level} confidence</span>
                  </>
                )}
              </button>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
