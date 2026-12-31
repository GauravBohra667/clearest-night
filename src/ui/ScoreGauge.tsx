import type { Rating } from '../scoring/week'
import { ARC, arcCells, cellPath } from './pixels'
import { RATING_WORDS } from './ratings'

/** The score as an arc of pixels from horizon to horizon. */
export function ScoreGauge({ score, rating }: { score: number; rating: Rating }) {
  const { lit, unlit } = arcCells(score)
  return (
    <div className="gauge">
      <svg viewBox={`0 0 ${ARC.width} ${ARC.height}`} shapeRendering="crispEdges" aria-hidden="true">
        <path d={cellPath(unlit)} className="gauge-track" />
        <path d={cellPath(lit)} className="gauge-value" />
      </svg>
      <p>
        <strong>{score}</strong>
        <span>out of 100</span>
        <b>{RATING_WORDS[rating]}</b>
      </p>
    </div>
  )
}
