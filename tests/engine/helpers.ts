import { deltaT, fromJulianDate, norm180, type Observer } from './engine'

export interface Place extends Observer {
  name: string
  zone: string
}

export const PLACES: Place[] = [
  { name: 'Keswick', latitude: 54.6, longitude: -3.13, zone: 'Europe/London' },
  { name: 'London', latitude: 51.51, longitude: -0.13, zone: 'Europe/London' },
  { name: 'Edinburgh', latitude: 55.95, longitude: -3.19, zone: 'Europe/London' },
  { name: 'Tromsø', latitude: 69.65, longitude: 18.96, zone: 'Europe/Oslo' },
  { name: 'Quito', latitude: -0.18, longitude: -78.47, zone: 'America/Guayaquil' },
  { name: 'Sydney', latitude: -33.87, longitude: 151.21, zone: 'Australia/Sydney' },
  { name: 'Lord Howe Island', latitude: -31.55, longitude: 159.08, zone: 'Australia/Lord_Howe' },
  { name: 'Kathmandu', latitude: 27.72, longitude: 85.32, zone: 'Asia/Kathmandu' },
  { name: 'South Pole', latitude: -90, longitude: 0, zone: 'Antarctica/McMurdo' },
]
export const place = (name: string): Place => PLACES.find((p) => p.name === name)!

/** Unix time for a Julian Ephemeris Date, as used in textbook examples. */
export function fromJde(jde: number): number {
  const ms = fromJulianDate(jde)
  return ms - deltaT(ms) * 1000
}

/** Collects errors so tests can report what was measured, not just pass. */
export class Errors {
  private readonly items: Array<{ error: number; label: string }> = []
  add(error: number, label: string): void {
    this.items.push({ error: Math.abs(error), label })
  }
  get count(): number {
    return this.items.length
  }
  get max(): number {
    return Math.max(...this.items.map((i) => i.error))
  }
  report(what: string, unit: string): void {
    const worst = this.items.reduce((a, b) => (b.error > a.error ? b : a))
    const mean = this.items.reduce((s, i) => s + i.error, 0) / this.count
    console.log(
      `[accuracy] ${what}: mean ${mean.toFixed(4)}, worst ${worst.error.toFixed(4)} ${unit} (n=${this.count}, worst at ${worst.label})`,
    )
  }
}

export const angleGap = (a: number, b: number): number => Math.abs(norm180(a - b))
