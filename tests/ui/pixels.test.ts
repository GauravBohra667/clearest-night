import { describe, expect, it } from 'vitest'
import { arcCells, arcSteps, isLit, planScene } from '../../src/ui/pixels'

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

describe('moving pixel art', () => {
  /** Notes every block painted, in place of a real canvas. */
  function recorder() {
    const blocks: Array<{ colour: string; x: number; w: number; h: number }> = []
    const ctx = { fillStyle: '', fillRect(x: number, _y: number, w: number, h: number) { blocks.push({ colour: ctx.fillStyle, x, w, h }) } }
    return { blocks, ctx: ctx as unknown as CanvasRenderingContext2D }
  }
  const times = Array.from({ length: 300 }, (_, i) => i * 1.7)

  it('fills the arc from left to right without losing a block', () => {
    const { lit } = arcCells(63)
    const steps = arcSteps(lit, 6)
    expect(steps.flat()).toHaveLength(lit.length)
    expect(new Set(steps.flat().map(String)).size).toBe(lit.length)
    expect(Math.max(...steps[0]!.map(([x]) => x))).toBeLessThan(4)
  })

  it('keeps as many clouds as the forecast while they drift', () => {
    for (const [cloud, count] of [[0, 0], [30, 2], [60, 3], [100, 5]] as const) {
      const scene = planScene(360, 200, { cloud, red: false })
      for (const time of times) {
        const { blocks, ctx } = recorder()
        scene.moving(ctx, time)
        const bodies = blocks.filter((b) => b.colour === '#214a40' && b.h === 2 && b.w >= 16)
        expect(bodies).toHaveLength(count)
        expect(bodies.every((b) => b.x >= -b.w && b.x <= 360)).toBe(true)
      }
    }
  })

  it('paints only red in red mode, at any time', () => {
    const scene = planScene(360, 200, { cloud: 60, red: true })
    const { blocks, ctx } = recorder()
    scene.back(ctx)
    scene.front(ctx)
    for (const time of times) {
      scene.moving(ctx, time)
      scene.life(ctx, time)
    }
    expect([...new Set(blocks.map((b) => b.colour))].filter((c) => !/^#[0-9a-f]{2}0000$/.test(c))).toEqual([])
  })
})
