import { describe, expect, it } from 'vitest'
import { arcCells, isLit } from '../../src/ui/pixels'

describe('pixel art that shows real numbers', () => {
  it('lights the score’s share of the arc, to within 2 points', () => {
    const whole = arcCells(100).lit.length
    expect(arcCells(0).lit).toEqual([])
    expect(arcCells(100).unlit).toEqual([])
    for (let score = 0; score <= 100; score++) {
      const { lit, unlit } = arcCells(score)
      expect(lit.length + unlit.length).toBe(whole)
      expect(Math.abs((lit.length / whole) * 100 - score)).toBeLessThanOrEqual(2)
    }
  })

  it('lights the right share of the Moon', () => {
    const n = 400
    for (const illuminated of [0, 0.03, 0.25, 0.5, 0.8, 0.97, 1]) {
      let disc = 0
      let lit = 0
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        const x = ((i + 0.5) * 2) / n - 1
        const y = ((j + 0.5) * 2) / n - 1
        if (Math.hypot(x, y) > 1) continue
        disc++
        if (isLit(x, y, illuminated)) lit++
      }
      expect(lit / disc).toBeCloseTo(illuminated, 2)
    }
  })
})
