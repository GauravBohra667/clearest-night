import type { Rating } from '../scoring/week'

export const RATING_WORDS: Record<Rating, string> = {
  excellent: 'Excellent', good: 'Good', fair: 'Fair', poor: 'Poor',
}

/** The score as an arc from horizon to horizon. */
export function ScoreGauge({ score, rating }: { score: number; rating: Rating }) {
  const arc = 'M14 100a86 86 0 0 1 172 0'
  return (
    <div className="gauge">
      <svg viewBox="0 0 200 108" aria-hidden="true">
        <path d={arc} className="gauge-track" />
        {score > 0 && <path d={arc} pathLength={100} strokeDasharray={`${score} 200`} className="gauge-value" />}
      </svg>
      <p>
        <strong>{score}</strong>
        <span>out of 100</span>
        <b>{RATING_WORDS[rating]}</b>
      </p>
    </div>
  )
}
