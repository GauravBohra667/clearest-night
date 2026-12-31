import { cellPath, isLit, isSea, type Cell } from './pixels'

interface Props {
  illuminated: number
  waxing: boolean
  /** South of the equator the Moon appears the other way up. */
  southern: boolean
}

const SIZE = 24

/** The Moon's shape as it looks from this hemisphere, in pixels. */
export function MoonDisc({ illuminated, waxing, southern }: Props) {
  const dark: Cell[] = []
  const lit: Cell[] = []
  const seas: Cell[] = []
  for (let j = 0; j < SIZE; j++) {
    for (let i = 0; i < SIZE; i++) {
      const turn = southern ? -1 : 1
      const x = (((i + 0.5) * 2) / SIZE - 1) * turn
      const y = (((j + 0.5) * 2) / SIZE - 1) * turn
      if (Math.hypot(x, y) > 1) continue
      const cells = !isLit(waxing ? x : -x, y, illuminated) ? dark : isSea(x, y) ? seas : lit
      cells.push([i, j])
    }
  }
  return (
    <svg className="moon-disc" viewBox={`0 0 ${SIZE} ${SIZE}`} shapeRendering="crispEdges" aria-hidden="true">
      <path d={cellPath(dark)} className="moon-shadow" />
      <path d={cellPath(lit)} className="moon-lit" />
      <path d={cellPath(seas)} className="moon-sea" />
    </svg>
  )
}
