/**
 * Meteor showers, with the rate you might really see rather than the headline.
 *
 * Figures: International Meteor Organization, 2027 Meteor Shower Calendar,
 * table 5 (edited by Jürgen Rendtel). https://www.imo.net
 */
import {
  DAY, HOUR, centuries, compassPoint, julianEphemerisDate, sunPosition, starToHorizontal,
  type CompassPoint, type Equatorial, type Night, type Observer,
} from '../engine'
import { norm180, separation, sin } from '../engine/angles'
import { dimming, faintestAt, type SkyLevel } from './limits'
import type { Moment } from './targets'

export interface Shower {
  name: string
  /** Month and day, inclusive. */
  from: string
  to: string
  /** The Sun's position along its yearly path at the peak, degrees (year 2000). */
  peak: number
  /** Where the meteors seem to come from. */
  radiant: Equatorial
  radiantName: string
  /** Meteors an hour in a perfect sky with the radiant overhead. */
  zhr: number
  /** How quickly numbers grow towards fainter meteors. */
  r: number
  /** Km a second. */
  speed: number
  /** The strong part lasts only a few hours. */
  brief?: boolean
}

export const SHOWERS: Shower[] = [
  { name: 'Quadrantids', from: '12-28', to: '01-12', peak: 283.15, radiant: { ra: 230, dec: 49 }, radiantName: 'Boötes', zhr: 80, r: 2.1, speed: 41, brief: true },
  { name: 'Lyrids', from: '04-14', to: '04-30', peak: 32.32, radiant: { ra: 271, dec: 34 }, radiantName: 'Lyra', zhr: 18, r: 2.1, speed: 49 },
  { name: 'Eta Aquariids', from: '04-19', to: '05-28', peak: 45.5, radiant: { ra: 338, dec: -1 }, radiantName: 'Aquarius', zhr: 50, r: 2.4, speed: 66 },
  { name: 'Alpha Capricornids', from: '07-03', to: '08-15', peak: 128, radiant: { ra: 307, dec: -10 }, radiantName: 'Capricornus', zhr: 5, r: 2.5, speed: 23 },
  { name: 'Southern Delta Aquariids', from: '07-12', to: '08-23', peak: 128, radiant: { ra: 340, dec: -16 }, radiantName: 'Aquarius', zhr: 25, r: 2.5, speed: 41 },
  { name: 'Perseids', from: '07-17', to: '08-24', peak: 140, radiant: { ra: 48, dec: 58 }, radiantName: 'Perseus', zhr: 110, r: 2.2, speed: 59 },
  { name: 'Draconids', from: '10-06', to: '10-10', peak: 195.4, radiant: { ra: 263, dec: 56 }, radiantName: 'Draco', zhr: 5, r: 2.6, speed: 20, brief: true },
  { name: 'Orionids', from: '10-02', to: '11-07', peak: 208, radiant: { ra: 95, dec: 16 }, radiantName: 'Orion', zhr: 20, r: 2.5, speed: 66 },
  { name: 'Southern Taurids', from: '09-20', to: '11-20', peak: 223, radiant: { ra: 52, dec: 15 }, radiantName: 'Taurus', zhr: 7, r: 2.3, speed: 27 },
  { name: 'Northern Taurids', from: '10-20', to: '12-10', peak: 230, radiant: { ra: 58, dec: 22 }, radiantName: 'Taurus', zhr: 5, r: 2.3, speed: 29 },
  { name: 'Leonids', from: '11-06', to: '11-30', peak: 235.27, radiant: { ra: 152, dec: 22 }, radiantName: 'Leo', zhr: 15, r: 2.5, speed: 71 },
  { name: 'Geminids', from: '12-04', to: '12-20', peak: 262.2, radiant: { ra: 112, dec: 33 }, radiantName: 'Gemini', zhr: 150, r: 2.6, speed: 35 },
  { name: 'Ursids', from: '12-17', to: '12-26', peak: 270.7, radiant: { ra: 217, dec: 76 }, radiantName: 'Ursa Minor', zhr: 10, r: 2.8, speed: 33, brief: true },
]

/** The Sun's longitude measured from the year 2000's starting point, as the calendar does. */
export const solarLongitude = (ms: number): number =>
  sunPosition(ms).longitude - 1.396971 * centuries(julianEphemerisDate(ms))

/** The peak closest to a moment: the Sun returns to the same point every year. */
export function peakNear(shower: Shower, ms: number): number {
  let guess = ms
  for (let i = 0; i < 6; i++) guess += (norm180(shower.peak - solarLongitude(guess)) / 0.98565) * DAY
  return guess
}

/**
 * Meteors an hour one person might see: the standard formula, turned round.
 * Perfect-sky rate × height of the radiant ÷ r^(6.5 - faintest star).
 */
export const hourlyRate = ({ zhr, r }: Pick<Shower, 'zhr' | 'r'>, radiantAltitude: number, faintest: number): number =>
  radiantAltitude <= 0 ? 0 : (zhr * sin(radiantAltitude)) / r ** (6.5 - Math.min(6.5, faintest))

export interface ShowerNight {
  shower: Shower
  peakAt: number
  /** The peak falls in this night, noon to noon. */
  isPeakNight: boolean
  /** Null if the radiant never gets up while the sky is dark. */
  best: { ms: number; altitude: number; direction: CompassPoint } | null
  /** Meteors an hour at the best time, for the peak night only. */
  rate: number | null
  /** Moonlight is hiding at least half of what a moonless night would show. */
  moonlit: boolean
}

const MIN_RADIANT = 10
/** You watch the open sky, not the radiant, so judge brightness part-way up. */
const WATCH_ALTITUDE = 50

export function showerNight(shower: Shower, night: Night, moments: Moment[], sky: SkyLevel, observer: Observer): ShowerNight {
  const peakAt = peakNear(shower, (night.start + night.end) / 2)
  const isPeakNight = peakAt >= night.start && peakAt < night.end
  let best: { ms: number; altitude: number; azimuth: number; rate: number; moonless: number } | null = null
  for (const { ms, sunAltitude, moon } of moments) {
    if (sunAltitude > -12) continue
    const { altitude, azimuth } = starToHorizontal(shower.radiant, observer, ms)
    if (altitude < MIN_RADIANT) continue
    // Look a third of the sky away from the Moon.
    const apart = Math.max(60, separation(moon.azimuth, moon.altitude, azimuth, WATCH_ALTITUDE))
    const overhead = dimming(WATCH_ALTITUDE)
    const rate = hourlyRate(shower, altitude, faintestAt(sky, sunAltitude, moon, WATCH_ALTITUDE, apart) + overhead)
    const moonless = hourlyRate(shower, altitude, faintestAt(sky, sunAltitude, { ...moon, altitude: -90 }, WATCH_ALTITUDE, apart) + overhead)
    if (!best || rate > best.rate) best = { ms, altitude, azimuth, rate, moonless }
  }
  return {
    shower, peakAt, isPeakNight,
    best: best && { ms: best.ms, altitude: best.altitude, direction: compassPoint(best.azimuth) },
    rate: isPeakNight && best ? best.rate : null,
    moonlit: best !== null && best.rate < best.moonless / 2,
  }
}

const monthDay = (date: string) => date.slice(5)

export const isActive = ({ from, to }: Shower, date: string): boolean => {
  const day = monthDay(date)
  return from <= to ? day >= from && day <= to : day >= from || day <= to
}

/** Showers active on this night, the strongest first. */
export const showersOn = (night: Night, moments: Moment[], sky: SkyLevel, observer: Observer): ShowerNight[] =>
  SHOWERS.filter((s) => isActive(s, night.date))
    .map((s) => showerNight(s, night, moments, sky, observer))
    .sort((a, b) => Number(b.isPeakNight) - Number(a.isPeakNight) || b.shower.zhr - a.shower.zhr)

/** The next well-known shower to peak after this night. */
export function nextShower(after: number): { shower: Shower; peakAt: number } {
  const upcoming = SHOWERS.filter((s) => s.zhr >= 10).map((shower) => {
    let peakAt = peakNear(shower, after)
    if (peakAt < after) peakAt = peakNear(shower, after + 365.25 * DAY - HOUR)
    if (peakAt < after) peakAt = peakNear(shower, peakAt + 366 * DAY)
    return { shower, peakAt }
  })
  return upcoming.reduce((a, b) => (b.peakAt < a.peakAt ? b : a))
}

/** An honest, rounded rate: these estimates aren't good to single meteors. */
export function rateInWords(rate: number): string {
  if (rate < 1.5) return 'one an hour or fewer'
  if (rate < 4) return 'a few an hour'
  if (rate < 8) return 'about 5 an hour'
  if (rate < 30) return `about ${Math.round(rate / 5) * 5} an hour`
  return `about ${Math.round(rate / 10) * 10} an hour`
}
