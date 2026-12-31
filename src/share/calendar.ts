/** A calendar file (iCalendar, RFC 5545) for one night. */
import { sharedName, type Plan } from './plan'

const stamp = (ms: number) => new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g, '')

const escape = (text: string) => text.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\r?\n/g, '\\n')

/** Lines may be at most 75 bytes, and continue after a space. */
function fold(line: string): string {
  const encoder = new TextEncoder()
  const parts: string[] = []
  let part = ''
  let bytes = 0
  for (const character of line) {
    const size = encoder.encode(character).length
    if (bytes + size > 74) {
      parts.push(part)
      part = ''
      bytes = 0
    }
    part += character
    bytes += size
  }
  return [...parts, part].join('\r\n ')
}

export function calendarFile(plan: Plan, link: string, now: number): string {
  const { place, date, start, end } = plan
  const description = [
    `${plan.score} out of 100 (${plan.rating.toLowerCase()}). ${plan.detail}`,
    plan.confidence,
    `${plan.forecastFrom} Forecasts change, so check again before you go:`,
    link,
    'Weather data by Open-Meteo.com (https://open-meteo.com/).',
  ].join('\n')
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Clearest Night//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    // The same night and place keep the same ID, so adding it again updates it.
    `UID:${date}_${place.latitude}_${place.longitude}@clearest-night`,
    `DTSTAMP:${stamp(now)}`, `DTSTART:${stamp(start)}`, `DTEND:${stamp(end)}`,
    `SUMMARY:${escape(`Stargazing: ${sharedName(place)}`)}`,
    `LOCATION:${escape([sharedName(place), place.region].filter(Boolean).join(', '))}`,
    `DESCRIPTION:${escape(description)}`,
    'END:VEVENT', 'END:VCALENDAR',
  ].map(fold).join('\r\n') + '\r\n'
}
