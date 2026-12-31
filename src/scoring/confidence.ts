/**
 * How far to trust a night's verdict.
 *
 * The ensemble is 51 runs of the same weather model with slightly different
 * starting points. If most runs give the same verdict, the forecast is steady.
 * Runs of one model can still all be wrong together, more so further ahead, so
 * confidence is also capped by how many nights away it is. The caps are our own
 * cautious judgement, not a measured success rate.
 */
export type ConfidenceLevel = 'high' | 'medium' | 'low'

export interface Confidence {
  level: ConfidenceLevel
  /** 0 to 1, after the cap. Used to compare nights, never shown as a chance. */
  value: number
  /** Runs that agree with the verdict, or null without an ensemble. */
  agreeing: number | null
  runs: number | null
}

const CAP_BY_NIGHT = [0.95, 0.9, 0.84, 0.74, 0.64, 0.54, 0.49]

export const levelFor = (value: number): ConfidenceLevel =>
  value >= 0.75 ? 'high' : value >= 0.55 ? 'medium' : 'low'

/**
 * @param nightsAhead 0 for tonight
 * @param isGood the verdict from the main forecast
 * @param memberIsGood the verdict each ensemble run would give
 */
export function confidenceFor(nightsAhead: number, isGood: boolean, memberIsGood: boolean[] | null): Confidence {
  const cap = CAP_BY_NIGHT[Math.min(nightsAhead, CAP_BY_NIGHT.length - 1)]!
  if (!memberIsGood || memberIsGood.length === 0) {
    // Without runs to compare we can't claim much, even for tonight.
    const value = Math.min(cap, 0.7)
    return { level: levelFor(value), value, agreeing: null, runs: null }
  }
  const agreeing = memberIsGood.filter((good) => good === isGood).length
  const value = Math.min(cap, agreeing / memberIsGood.length)
  return { level: levelFor(value), value, agreeing, runs: memberIsGood.length }
}
