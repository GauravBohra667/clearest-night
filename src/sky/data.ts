/** The star, constellation and object files in public/data. */
import type { Equatorial } from '../engine'

export interface Star extends Equatorial {
  magnitude: number
  /** B-V colour index: below 0 is blue-white, above 1.4 is orange-red. */
  colour: number
  name?: string
  /** Full name, such as "Orion". Only for named stars. */
  constellation?: string
}

export interface Constellation {
  id: string
  name: string
  /** 1 for the easiest to recognise, 3 for the faintest. */
  rank: number
  label: Equatorial
  lines: Equatorial[][]
}

export type ObjectKind = 'cluster' | 'globular' | 'nebula' | 'planetary' | 'remnant' | 'galaxy'

export interface DeepSkyObject extends Equatorial {
  id: string
  kind: ObjectKind
  magnitude: number
  /** Longest side, arcminutes. The Moon is about 30. */
  size: number
  constellation: string
}

/** Positions are for the year 2000. */
export interface SkyData {
  stars: Star[]
  constellations: Constellation[]
  objects: DeepSkyObject[]
}

type Pair = [number, number]
interface StarFile { stars: Array<[number, number, number, number]>; names: Record<string, [string, string]> }
interface ConstellationFile { constellations: Array<Omit<Constellation, 'label' | 'lines'> & { label: Pair; lines: Pair[][] }> }
interface ObjectFile { objects: DeepSkyObject[] }

export function parseSky(stars: StarFile, constellations: ConstellationFile, objects: ObjectFile): SkyData {
  const fullName = new Map(constellations.constellations.map((c) => [c.id, c.name]))
  const at = ([ra, dec]: Pair): Equatorial => ({ ra, dec })
  return {
    stars: stars.stars.map(([ra, dec, magnitude, colour], i) => {
      const named = stars.names[i]
      return { ra, dec, magnitude, colour, ...(named && { name: named[0], constellation: fullName.get(named[1]) ?? named[1] }) }
    }),
    constellations: constellations.constellations.map((c) => ({ ...c, label: at(c.label), lines: c.lines.map((l) => l.map(at)) })),
    objects: objects.objects,
  }
}

let loading: Promise<SkyData> | null = null

/** Fetched once, and saved for offline use with the rest of the app. */
export function loadSky(): Promise<SkyData> {
  loading ??= Promise.all(
    ['stars', 'constellations', 'objects'].map(async (name) => {
      const response = await fetch(`/data/${name}.json`)
      if (!response.ok) throw new Error(`${name}.json: ${response.status}`)
      return response.json() as Promise<unknown>
    }),
  ).then(([s, c, o]) => parseSky(s as StarFile, c as ConstellationFile, o as ObjectFile))
  // Let a failed download be tried again.
  loading.catch(() => { loading = null })
  return loading
}
