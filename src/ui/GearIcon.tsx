import { useEffect, useRef, useState } from 'react'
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
  const icon = useRef<SVGSVGElement>(null)
  // Blink or glint a few times on coming into view, then stop, so nothing runs where no one is looking.
  const [seen, setSeen] = useState(false)
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setSeen(entry!.isIntersecting))
    observer.observe(icon.current!)
    return () => observer.disconnect()
  }, [])
  const cells = (mark: string): Cell[] => ART[gear].flatMap((row, y) => [...row].flatMap((m, x): Cell[] => (m === mark ? [[x, y]] : [])))
  return (
    <svg ref={icon} className={seen ? `icon-${gear}` : undefined} viewBox="0 0 16 12" shapeRendering="crispEdges" aria-hidden="true">
      <path d={cellPath(cells('#'))} />
      <path d={cellPath(cells('o'))} className="glass" />
    </svg>
  )
}
