import type { CloudLevel } from './answer'
import { cellPath, type Cell } from './pixels'

/** The sky at a glance, in pixels: a star, a star behind a cloud, or a cloud. "*" is a star. */
const ART: Record<CloudLevel, string[]> = {
  clear: [
    '.....*......',
    '.....*......',
    '....***.....',
    '.*********..',
    '...*****....',
    '....***.....',
    '...**.**....',
    '...*...*....',
    '............',
  ],
  some: [
    '.......*....',
    '.....*****..',
    '......***...',
    '..##..*.*...',
    '.####.......',
    '.######.....',
    '.#########..',
    '.#########..',
    '............',
  ],
  cloudy: [
    '............',
    '....###.....',
    '...#####.#..',
    '.#########..',
    '.##########.',
    '.##########.',
    '.##########.',
    '............',
    '............',
  ],
}

export function CloudIcon({ level }: { level: CloudLevel }) {
  const cells = (mark: string): Cell[] => ART[level].flatMap((row, y) => [...row].flatMap((m, x): Cell[] => (m === mark ? [[x, y]] : [])))
  return (
    <svg className="cloud-icon" viewBox="0 0 12 9" shapeRendering="crispEdges" aria-hidden="true">
      <path d={cellPath(cells('*'))} className="cloud-star" />
      <path d={cellPath(cells('#'))} />
    </svg>
  )
}
