import { readFileSync } from 'node:fs'
import { describeNight, type Night } from '../../src/engine'
import { parseSky } from '../../src/sky/data'
import type { SkyLevel } from '../../src/sky/limits'
import { nightMoments, targetsFor } from '../../src/sky/targets'
import { place, type Place } from '../engine/helpers'

const file = (name: string) => JSON.parse(readFileSync(`public/data/${name}.json`, 'utf8'))
export const SKY = parseSky(file('stars'), file('constellations'), file('objects'))

export const nightAt = (name: string, noon: string): { night: Night; at: Place } => {
  const at = place(name)
  return { at, night: describeNight(Date.parse(noon), at, at.zone) }
}
export function targets(name: string, when: string, sky: SkyLevel) {
  const { night, at } = nightAt(name, when)
  return targetsFor(night, night, nightMoments(night, at), sky, SKY, at)
}
