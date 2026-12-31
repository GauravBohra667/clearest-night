/**
 * How good an hour is for stargazing, from 0 to 100.
 *
 *   score = 100 × cloud × darkness × moonlight × humidity × wind
 *
 * Every factor runs from 0 to 1. Because they multiply, a bad one can't be
 * rescued by the others: thick cloud always means a low score.
 *
 * The curves are judgements about what spoils a night, not physical laws.
 */
import { sin } from '../engine/angles'

type Point = readonly [input: number, factor: number]

/** Straight lines between points, flat beyond the ends. */
function curve(points: readonly Point[], x: number): number {
  const first = points[0]!
  if (x <= first[0]) return first[1]
  for (let i = 1; i < points.length; i++) {
    const [x1, y1] = points[i]!
    if (x > x1) continue
    const [x0, y0] = points[i - 1]!
    return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0)
  }
  return points[points.length - 1]![1]
}

/** Percent of sky covered. At 80% cloud even a perfect hour scores only 12. */
const CLOUD: readonly Point[] = [[0, 1], [10, 0.95], [25, 0.8], [50, 0.4], [80, 0.12], [100, 0]]
/** Height of the Sun, degrees. Nothing counts until civil twilight ends. */
const DARKNESS: readonly Point[] = [[-18, 1], [-15, 0.8], [-12, 0.45], [-9, 0.15], [-6, 0]]
/** Relative humidity, percent. Damp air brings haze and dew on lenses. */
const HUMIDITY: readonly Point[] = [[75, 1], [90, 0.92], [100, 0.75]]
/** Wind, km/h. It shakes telescopes and makes waiting around miserable. */
const WIND: readonly Point[] = [[15, 1], [30, 0.85], [50, 0.55], [80, 0.2]]
/** The most a full Moon overhead can take away. */
const MOON_WEIGHT = 0.55

export interface Conditions {
  /** Percent. */
  cloud: number
  humidity: number
  /** km/h. */
  wind: number
  /** Degrees. */
  sunAltitude: number
  moonAltitude: number
  /** Share of the Moon that is lit, 0 to 1. */
  moonLit: number
}

export interface Factors {
  cloud: number
  darkness: number
  moon: number
  humidity: number
  wind: number
}

export const cloudFactor = (percent: number): number => curve(CLOUD, percent)
export const darknessFactor = (sunAltitude: number): number => curve(DARKNESS, sunAltitude)
export const humidityFactor = (percent: number): number => curve(HUMIDITY, percent)
export const windFactor = (kmh: number): number => curve(WIND, kmh)

/** A Moon below the horizon costs nothing. A higher, fuller one costs more. */
export const moonFactor = (altitude: number, lit: number): number =>
  altitude <= 0 ? 1 : 1 - MOON_WEIGHT * lit * Math.sqrt(sin(altitude))

export function factorsFor(c: Conditions): Factors {
  return {
    cloud: cloudFactor(c.cloud),
    darkness: darknessFactor(c.sunAltitude),
    moon: moonFactor(c.moonAltitude, c.moonLit),
    humidity: humidityFactor(c.humidity),
    wind: windFactor(c.wind),
  }
}

export const combine = (f: Factors): number => 100 * f.cloud * f.darkness * f.moon * f.humidity * f.wind

export const scoreHour = (c: Conditions): number => combine(factorsFor(c))
