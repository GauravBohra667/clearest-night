interface Props {
  illuminated: number
  waxing: boolean
  /** South of the equator the Moon appears the other way up. */
  southern: boolean
}

/** The Moon's shape as it looks from this hemisphere. */
export function MoonDisc({ illuminated, waxing, southern }: Props) {
  const r = 46
  // The edge of the shadow is half an ellipse that narrows towards the quarters.
  const width = Math.abs(1 - 2 * illuminated) * r
  const bulge = illuminated > 0.5 ? 1 : 0
  const lit = `M50 ${50 - r} A${r} ${r} 0 0 1 50 ${50 + r} A${width} ${r} 0 0 ${bulge} 50 ${50 - r}Z`
  const flip = waxing === southern
  return (
    <svg className="moon-disc" viewBox="0 0 100 100" aria-hidden="true">
      <circle cx="50" cy="50" r={r} className="moon-shadow" />
      <path d={lit} className="moon-lit" transform={flip ? 'rotate(180 50 50)' : undefined} />
    </svg>
  )
}
