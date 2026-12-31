/**
 * Links that open a place and night. The details go after the "#", which
 * browsers never send to the server, so the website can't log them.
 */
import { roundCoordinate, type Place } from '../places/place'
import { sharedName } from './plan'

export interface Shared {
  place: Place
  /** The evening's date, or null for the coming week. */
  night: string | null
}

export function shareLink(base: string, place: Place, night: string | null): string {
  const details = new URLSearchParams({
    at: `${roundCoordinate(place.latitude)},${roundCoordinate(place.longitude)}`,
    name: sharedName(place), area: place.region, zone: place.zone, ...(night && { night }),
  })
  return `${base.split('#')[0]}#${details}`
}

/** Links can be written by anyone, so keep only short, plain text. */
const plain = (text: string | null, most: number) => (text ?? '').replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').trim().slice(0, most)

function realDate(text: string | null): string | null {
  if (!text || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return null
  const date = new Date(`${text}T00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(text) ? text : null
}

/** What a link points to, or null if it isn't one of ours or doesn't make sense. */
export function readShared(hash: string, isValidZone: (zone: string) => boolean): Shared | null {
  const details = new URLSearchParams(hash.replace(/^#/, ''))
  const at = /^(-?\d{1,2}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)$/.exec(details.get('at') ?? '')
  const zone = details.get('zone') ?? ''
  if (!at || !zone || !isValidZone(zone)) return null
  const latitude = roundCoordinate(Number(at[1]))
  const longitude = roundCoordinate(Number(at[2]))
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null
  return {
    place: { name: plain(details.get('name'), 60) || 'Shared location', region: plain(details.get('area'), 80), latitude, longitude, zone },
    night: realDate(details.get('night')),
  }
}
