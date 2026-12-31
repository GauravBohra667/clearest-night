import { useState } from 'react'
import { HOUR, MINUTE, type Interval, type Night } from '../engine'

const STEP = 10 * MINUTE

/** Sunset to sunrise with an hour either side, or the whole day if the Sun does neither. */
export function timelineRange(night: Night): Interval {
  const { sunset, sunrise } = night.sun
  // Whole ten-minute steps, so the sliders stop on round times.
  return {
    start: sunset === null ? night.start : Math.max(night.start, Math.floor((sunset - HOUR) / STEP) * STEP),
    end: sunrise === null ? night.end : Math.min(night.end, Math.ceil((sunrise + HOUR) / STEP) * STEP),
  }
}

export interface NightTime {
  range: Interval
  ms: number
  /** Following the clock. */
  live: boolean
  /** Now is within this night, so it's possible to follow the clock. */
  canGoLive: boolean
  step: number
  steps: number
  setStep: (step: number) => void
  setMs: (ms: number) => void
  goLive: () => void
}

/** The moment shown on the timeline and the sky map, shared so they always agree. */
export function useNightTime(night: Night, now: number, bestStart: number | undefined): NightTime {
  const range = timelineRange(night)
  const [chosen, setChosen] = useState<number | null>(null)
  const steps = Math.floor((range.end - range.start) / STEP)
  const toStep = (ms: number) => Math.max(0, Math.min(steps, Math.round((ms - range.start) / STEP)))
  const canGoLive = now > range.start && now < range.end
  const live = canGoLive && chosen === null
  const step = chosen ?? toStep(canGoLive ? now : bestStart ?? night.sun.darkestAt)
  return {
    range, live, canGoLive, step, steps,
    ms: live ? now : range.start + step * STEP,
    setStep: setChosen,
    setMs: (ms) => setChosen(toStep(ms)),
    goLive: () => setChosen(null),
  }
}
