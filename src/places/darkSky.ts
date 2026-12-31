/**
 * UK areas with an official dark sky award. Each was checked on 31 December
 * 2026 against the linked page, which belongs to the area itself or, for the
 * North York Moors, to the neighbouring park that was awarded with it.
 *
 * The coordinates are a village in or beside the area (from GeoNames), used to
 * fetch its forecast. They aren't viewing spots, and no darkness is measured.
 */
import { sin, cos, asin } from '../engine/angles'
import { placeKey, type Place } from './place'

export interface DarkPlace extends Place {
  source: string
  note?: string
}

const area = (
  name: string, award: string, village: string, latitude: number, longitude: number, source: string, note?: string,
): DarkPlace => ({
  name, region: `${award}, forecast for ${village}`, latitude, longitude, zone: 'Europe/London', source, ...(note && { note }),
})

const PARK = 'Dark Sky Park'
const RESERVE = 'Dark Sky Reserve'

export const DARK_PLACES: readonly DarkPlace[] = [
  area('Bannau Brycheiniog', RESERVE, 'Libanus', 51.92, -3.47, 'https://bannaubrycheiniog.org/bannau-brycheiniog-brecon-beacons-international-dark-sky-reserve/', 'Also called the Brecon Beacons.'),
  area('Bodmin Moor', 'Dark Sky Landscape', 'Bolventor', 50.56, -4.57, 'https://cornwall-landscape.org/project/dark-skies/'),
  area('Cranborne Chase', RESERVE, 'Sixpenny Handley', 50.95, -2, 'https://cranbornechase.org.uk/our-work/dark-night-skies/'),
  area('Davagh Forest', PARK, 'Broughderg', 54.72, -7, 'https://omdarksky.com/', 'Home of the OM observatory.'),
  area('Elan Valley', PARK, 'Rhayader', 52.3, -3.51, 'https://elanvalley.org.uk/explore/dark-skies/'),
  area('Eryri', RESERVE, 'Beddgelert', 53.01, -4.11, 'https://eryri.gov.wales/discover/landscapes-and-wildlife/dark-skies/', 'Also called Snowdonia.'),
  area('Exmoor', RESERVE, 'Exford', 51.13, -3.64, 'https://www.exmoor-nationalpark.gov.uk/exmoor-for-everyone/stargazing-and-dark-skies'),
  area('Galloway Forest', PARK, 'Glentrool Village', 55.07, -4.57, 'https://forestryandland.gov.scot/visit/forest-parks/galloway-forest-park/galloway-international-dark-sky-park'),
  area('Isle of Coll', 'Dark Sky Community', 'Arinagour', 56.63, -6.53, 'https://visitcoll.co.uk/', 'An island, so check ferries.'),
  area('North York Moors', RESERVE, 'Danby', 54.47, -0.91, 'https://www.yorkshiredales.org.uk/news/dark-sky-reserve-success-for-national-parks'),
  area('Northumberland', PARK, 'Kielder', 55.23, -2.59, 'https://www.visitkielder.com/See-and-do/dark-skies/'),
  area('South Downs', RESERVE, 'Cocking', 50.95, -0.75, 'https://www.southdowns.gov.uk/dark-skies-hub/'),
  area('Tomintoul and Glenlivet', PARK, 'Tomintoul', 57.25, -3.38, 'https://cairngorms.co.uk/towns-and-villages/tomintoul'),
  area('Yorkshire Dales', RESERVE, 'Malham', 54.06, -2.15, 'https://www.yorkshiredales.org.uk/visit/things-to-do/outdoor-activities/stargazing'),
]

const KEYS = new Set(DARK_PLACES.map(placeKey))
export const isDarkPlace = (key: string): boolean => KEYS.has(key)

type Spot = Pick<Place, 'latitude' | 'longitude'>

/** Straight-line distance over the Earth's surface, km (haversine). */
export function distanceKm(a: Spot, b: Spot): number {
  const h =
    sin((b.latitude - a.latitude) / 2) ** 2 +
    cos(a.latitude) * cos(b.latitude) * sin((b.longitude - a.longitude) / 2) ** 2
  return 2 * 6371 * ((asin(Math.min(1, Math.sqrt(h))) * Math.PI) / 180)
}

/** Dark sky areas with their distance from here, nearest first. */
export const darkPlacesFrom = (here: Spot): Array<{ place: DarkPlace; km: number }> =>
  DARK_PLACES.map((place) => ({ place, km: distanceKm(here, place) })).sort((a, b) => a.km - b.km)
