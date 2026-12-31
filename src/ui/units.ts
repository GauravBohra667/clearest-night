/** Temperature and wind in the units people in this country expect. */
import { homeCountry } from '../places/home'

const MILES = ['GB', 'US', 'LR', 'MM']
const FAHRENHEIT = ['US', 'LR', 'BS', 'BZ', 'KY', 'PW']

export const temperature = (celsius: number, country = homeCountry() ?? ''): string =>
  FAHRENHEIT.includes(country) ? `${Math.round(celsius * 1.8 + 32)}°F` : `${Math.round(celsius) || 0}°C`

/** "40 miles", or kilometres where people use them. */
export const distance = (km: number, country = homeCountry() ?? ''): string =>
  MILES.includes(country) ? `${Math.round(km / 1.609344)} miles` : `${Math.round(km)} km`

export const windSpeed = (kmh: number, country = homeCountry() ?? ''): string =>
  MILES.includes(country) ? `${Math.round(kmh / 1.609344)} mph` : `${Math.round(kmh)} km/h`
