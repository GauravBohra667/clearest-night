/** Finding the best unbroken run of hours in a night. */

export interface Block {
  /** Index of the first hour, and of the hour after the last. */
  from: number
  to: number
}

/** Hours must be within this share of the night's best hour to help a block. */
const QUALITY = 0.75

/**
 * The best run of consecutive hours. Each hour adds how far it is above a bar
 * set at 75% of the best hour, or takes away how far it falls short, so a run
 * grows while hours are nearly as good as the best and stops when they aren't.
 * Hours without data (null) break a run. Returns null if nothing scores above zero.
 */
export function bestBlock(scores: ReadonlyArray<number | null>): Block | null {
  const peak = Math.max(0, ...scores.map((s) => s ?? 0))
  if (peak <= 0) return null
  const bar = peak * QUALITY
  let best: Block | null = null
  let bestTotal = 0
  let from = 0
  let total = 0
  scores.forEach((score, i) => {
    if (score === null) {
      total = 0
      from = i + 1
      return
    }
    if (total <= 0) {
      total = 0
      from = i
    }
    total += score - bar
    if (total > bestTotal) {
      bestTotal = total
      best = { from, to: i + 1 }
    }
  })
  return best
}

/** Three good hours is a proper session. Shorter spells lose up to 15%. */
const FULL_SESSION_HOURS = 3
const SHORT_SPELL_LOSS = 0.15

/** One score for the night: the block's average, trimmed if it's short. */
export function blockScore(scores: ReadonlyArray<number | null>, { from, to }: Block): number {
  const hours = to - from
  const mean = scores.slice(from, to).reduce<number>((sum, s) => sum + (s ?? 0), 0) / hours
  const missing = Math.max(0, 1 - (hours - 1) / (FULL_SESSION_HOURS - 1))
  return mean * (1 - SHORT_SPELL_LOSS * missing)
}
