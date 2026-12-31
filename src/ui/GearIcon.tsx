import type { Gear } from '../sky/catalogue'
import { cellPath, type Cell } from './pixels'

/** What to look with, in pixels. "o" is glass. */
const ART: Record<Gear, string[]> = {
  eyes: [
    '................',
    '....########....',
    '..##........##..',
    '.#....oooo....#.',
    '#....oo##oo....#',
    '#....o####o....#',
    '#....oo##oo....#',
    '.#....oooo....#.',
    '..##........##..',
    '....########....',
    '................',
    '................',
  ],
  binoculars: [
    '...###....###...',
    '...###....###...',
    '..#####..#####..',
    '..#####..#####..',
    '..############..',
    '.######..######.',
    '.######..######.',
    '################',
    '#######..#######',
    '#ooooo#..#ooooo#',
    '#ooooo#..#ooooo#',
    '.#####....#####.',
  ],
  telescope: [
    '............##..',
    '..........####o.',
    '........######oo',
    '.....##.#####.o.',
    '...#####.##.....',
    '.#######........',
    '##.####.........',
    '#...#.#.........',
    '....#.##........',
    '...#..#.#.......',
    '..##..#.##......',
    '..#...#..#......',
  ],
}

export function GearIcon({ gear }: { gear: Gear }) {
  const cells = (mark: string): Cell[] => ART[gear].flatMap((row, y) => [...row].flatMap((m, x): Cell[] => (m === mark ? [[x, y]] : [])))
  return (
    <svg viewBox="0 0 16 12" shapeRendering="crispEdges" aria-hidden="true">
      <path d={cellPath(cells('#'))} />
      <path d={cellPath(cells('o'))} className="glass" />
    </svg>
  )
}
