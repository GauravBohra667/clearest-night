import { useSyncExternalStore } from 'react'
import { isDarkPlace } from '../places/darkSky'
import { loadSkyLevel, onSkyLevelChange } from '../sky/saved'
import type { SkyLevel } from '../sky/limits'

export const LEVELS: Array<{ level: SkyLevel; name: string; hint: string }> = [
  { level: 'city', name: 'City', hint: 'A handful of stars' },
  { level: 'town', name: 'Town', hint: 'A few dozen stars' },
  { level: 'village', name: 'Village', hint: 'Hundreds of stars' },
  { level: 'country', name: 'Countryside', hint: 'Clear Milky Way' },
]

export interface SkyChoice {
  level: SkyLevel
  /** Picked by the reader, rather than assumed. */
  chosen: boolean
}

export function skyChoice(key: string): SkyChoice {
  const saved = loadSkyLevel(key)
  return { level: saved ?? (isDarkPlace(key) ? 'country' : 'town'), chosen: saved !== null }
}

/** Redraws whenever anyone changes how dark a place is. */
export function useSkyChoices(keys: readonly string[]): SkyChoice[] {
  useSyncExternalStore(onSkyLevelChange, () => keys.map(loadSkyLevel).join())
  return keys.map(skyChoice)
}
