import { cellPath, type Cell } from './pixels'
import { SECTIONS, type Section } from './sections'

const ART: Record<Section, string[]> = {
  best: [
    '.....##.....',
    '.....##.....',
    '....####....',
    '############',
    '.##########.',
    '..########..',
    '...######...',
    '..########..',
    '..###..###..',
    '.###....###.',
    '.#........#.',
  ],
  hours: [
    '......##....',
    '......##....',
    '......##....',
    '...##.##....',
    '...##.##....',
    '...##.##.##.',
    '##.##.##.##.',
    '##.##.##.##.',
    '##.##.##.##.',
    '............',
    '############',
  ],
  look: [
    '.........##.',
    '.......####.',
    '.....#######',
    '..##.####.#.',
    '####.##.....',
    '###.........',
    '#..###......',
    '...#.#......',
    '..##.##.....',
    '..#...#.....',
    '.##...##....',
  ],
  map: [
    '##........##',
    '##.......###',
    '..#.....#...',
    '...#...#....',
    '....###.....',
    '....###.....',
    '....#.......',
    '...#........',
    '.##.....##..',
    '.##.####.##.',
    '...#....##..',
  ],
  compare: [
    '.###....###.',
    '#####..#####',
    '##.##..##.##',
    '#####..#####',
    '.###....###.',
    '.###....###.',
    '..#......#..',
    '..#......#..',
    '............',
    '.###....###.',
    '............',
  ],
}

/** Moves between sections. Along the top on a computer, along the bottom on a phone. */
export function SectionMenu({ section, onOpen }: { section: Section; onOpen: (section: Section) => void }) {
  return (
    <nav className="menu" aria-label="Sections">
      {SECTIONS.map(({ id, label }) => {
        const cells = ART[id].flatMap((row, y) => [...row].flatMap((mark, x): Cell[] => (mark === '#' ? [[x, y]] : [])))
        return (
          <button key={id} type="button" aria-current={id === section ? 'page' : undefined} onClick={() => onOpen(id)}>
            <svg viewBox="0 0 12 11" shapeRendering="crispEdges" aria-hidden="true"><path d={cellPath(cells)} /></svg>
            {label}
          </button>
        )
      })}
    </nav>
  )
}
