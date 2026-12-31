/** Paints the sky map. Returns what was drawn where, so taps can name things. */
import {
  darknessAt, moonHorizontal, moonPhase, planetPosition, precess, sunHorizontal, toHorizontal, PLANETS,
  type Horizontal, type Observer,
} from '../engine'
import { isLit, isSea } from './pixels'
import { separation } from '../engine/angles'
import type { SkyData } from '../sky/data'
import { dimming, faintestAt, type SkyLevel } from '../sky/limits'
import { camera, groundVector, skyTurner, starVector, type Point, type Vector, type View } from '../sky/projection'
import { whereIs, type Target } from '../sky/targets'

/** Sky data turned into vectors for one date, which is the slow part. */
export interface PreparedSky {
  stars: Array<{ v: Vector; magnitude: number; tint: string; name?: string; constellation?: string }>
  constellations: Array<{ name: string; rank: number; label: Vector; lines: Vector[][] }>
}

/** Real star colours are faint, so only hint at them. */
const tintFor = (colour: number) => (colour < 0.1 ? '#dbe6ff' : colour < 0.9 ? '#f6f7fb' : colour < 1.35 ? '#ffeccf' : '#ffd9b0')

const NORMAL = {
  sky: { day: '#8a4a30', civil: '#6b3430', nautical: '#431e28', astronomical: '#21111a', dark: '#030606' },
  ground: '#12201c', text: '#f0f7e8', muted: '#abc2b6', line: '#5f8f6f', accent: '#b9e986',
  sun: '#b9e986', moonDark: '#2a3f38', moonLit: '#f0f7e8', moonSea: '#cfdcc4',
  Mercury: '#cbb8a6', Venus: '#ffe9bd', Mars: '#ff7a4d', Jupiter: '#f3b983', Saturn: '#f4d58a', Uranus: '#8fe3dc', Neptune: '#86a8ff',
}
/** Red light only, for red night mode. */
const RED: typeof NORMAL = {
  sky: { day: '#5a0000', civil: '#430000', nautical: '#2c0000', astronomical: '#170000', dark: '#000000' },
  ground: '#1c0000', text: '#ff0000', muted: '#f00000', line: '#7a0000', accent: '#ff0000',
  sun: '#ff0000', moonDark: '#4a0000', moonLit: '#ff0000', moonSea: '#c00000',
  Mercury: '#ff0000', Venus: '#ff0000', Mars: '#ff0000', Jupiter: '#ff0000', Saturn: '#ff0000', Uranus: '#ff0000', Neptune: '#ff0000',
}

export function prepareSky(data: SkyData, ms: number): PreparedSky {
  const now = (p: { ra: number; dec: number }) => starVector(precess(p, ms))
  return {
    stars: data.stars.map((s) => ({ ...s, v: now(s), tint: tintFor(s.colour) })),
    constellations: data.constellations.map((c) => ({ ...c, label: now(c.label), lines: c.lines.map((l) => l.map(now)) })),
  }
}

export interface Drawn extends Point {
  name: string
  what: string
  at: Horizontal
  /** Tapped things win by closeness, then importance. */
  weight: number
}

const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
const FONT = `'Chakra Petch', system-ui, sans-serif`

interface Scene {
  sky: PreparedSky
  observer: Observer
  ms: number
  view: View
  level: SkyLevel
  targets: Target[]
  selected: string | null
  /** Moves the corners round the selected target outwards, or inwards if negative. */
  reach?: number
  red: boolean
}

export function drawSky(ctx: CanvasRenderingContext2D, width: number, height: number, scene: Scene): Drawn[] {
  const { sky, observer, ms, view, level, targets, selected, red, reach = 0 } = scene
  const paint = red ? RED : NORMAL
  const cam = camera(view, width, height)
  const turn = skyTurner(observer, ms)
  const sun = sunHorizontal(ms, observer)
  const moon = moonHorizontal(ms, observer)
  const phase = moonPhase(ms)
  const drawn: Drawn[] = []

  // Ground first, then the dome of sky on top of it.
  ctx.fillStyle = paint.ground
  ctx.fillRect(0, 0, width, height)
  const { horizon } = cam
  const dome = new Path2D()
  if ('radius' in horizon) dome.arc(horizon.x, horizon.y, horizon.radius, 0, 2 * Math.PI)
  else dome.rect(-10, -10, width + 20, horizon.y + 10)
  ctx.fillStyle = paint.sky[darknessAt(sun.altitude)]
  ctx.fill(dome)
  ctx.save()
  ctx.clip(dome)

  const visible = (p: Point | null): p is Point => p !== null && p.x > -40 && p.y > -40 && p.x < width + 40 && p.y < height + 40

  // Constellation lines show where to look even when the sky is too bright for their stars.
  const night = sun.altitude < -4
  if (night) {
    ctx.strokeStyle = paint.line
    ctx.lineWidth = 1
    ctx.beginPath()
    for (const { lines } of sky.constellations) {
      for (const line of lines) {
        let pen = false
        for (const v of line) {
          const p = cam.project(turn(v))
          if (!p || Math.abs(p.x) > 4 * width || Math.abs(p.y) > 4 * height) { pen = false; continue }
          if (pen) ctx.lineTo(p.x, p.y)
          else ctx.moveTo(p.x, p.y)
          pen = true
        }
      }
    }
    ctx.stroke()
  }

  // Only the stars you could see from this kind of place.
  const faintest = faintestAt(level, sun.altitude, { ...moon, phaseAngle: Math.acos(2 * phase.illuminated - 1) * (180 / Math.PI) }, 90, 60)
  const zoom = Math.min(1.7, Math.max(1, (100 / view.field) ** 0.5))
  for (const star of sky.stars) {
    if (star.magnitude > faintest) break
    const g = turn(star.v)
    if (g[2] < 0) continue
    const altitude = Math.asin(g[2]) * (180 / Math.PI)
    const seen = star.magnitude + dimming(altitude)
    if (seen > faintest) continue
    const p = cam.project(g)
    if (!visible(p)) continue
    ctx.fillStyle = red ? paint.text : star.tint
    ctx.globalAlpha = Math.min(1, 0.45 + 0.25 * (faintest - seen))
    drawStar(ctx, p, Math.max(0.7, 3.6 - 0.62 * star.magnitude) * zoom)
    if (star.name) {
      drawn.push({ ...p, name: star.name, what: `a star in ${star.constellation}`, at: whereFrom(g), weight: star.magnitude })
    }
  }
  ctx.globalAlpha = 1

  // Labels are placed most important first, and skipped if they'd overlap.
  const boxes: Array<[number, number, number, number]> = []
  ctx.textBaseline = 'middle'
  const label = (text: string, x: number, y: number, colour: string, font: string, align: CanvasTextAlign = 'left', force = false) => {
    ctx.font = `${font} ${FONT}`
    const w = ctx.measureText(text).width
    // Labels sit to the right of what they name, or to the left near the edge.
    if (align === 'left' && x + w > width - 5) x -= w + 22
    const left = align === 'center' ? x - w / 2 : x
    const box: [number, number, number, number] = [left - 3, y - 9, left + w + 3, y + 9]
    if (!force && (box[0] < 2 || box[2] > width - 2 || box[1] < 2 || box[3] > height - 2)) return
    if (!force && boxes.some((b) => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1])) return
    boxes.push(box)
    ctx.textAlign = align
    ctx.lineWidth = 3
    ctx.lineJoin = 'round'
    ctx.strokeStyle = paint.sky[darknessAt(sun.altitude)]
    ctx.strokeText(text, x, y)
    ctx.fillStyle = colour
    ctx.fillText(text, x, y)
  }

  const chosen = targets.find((t) => t.id === selected)
  if (chosen) {
    const at = whereIs(chosen, ms, observer)
    const p = at.altitude > -1 ? cam.project(groundVector(at)) : null
    if (visible(p)) {
      ctx.strokeStyle = paint.accent
      ctx.lineWidth = 3
      // Corners around it, like a game's cursor.
      const out = 18 + reach
      ctx.beginPath()
      for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
        ctx.moveTo(p.x + i * out, p.y + j * (out - 9))
        ctx.lineTo(p.x + i * out, p.y + j * out)
        ctx.lineTo(p.x + i * (out - 9), p.y + j * out)
      }
      ctx.stroke()
      boxes.push([p.x - 20, p.y - 20, p.x + 20, p.y + 20])
      label(chosen.name, p.x, p.y + (p.y > height - 60 ? -32 : 32), paint.accent, '600 14px', 'center')
    }
  }

  if (sun.altitude > -1) {
    const p = cam.project(groundVector(sun))
    if (visible(p)) {
      ctx.fillStyle = paint.sun
      drawDisc(ctx, p, 12, 3)
      label('Sun', p.x + 17, p.y, paint.text, '600 14px')
      drawn.push({ ...p, name: 'The Sun', what: 'never look at it through binoculars or a telescope', at: sun, weight: -9 })
    }
  }

  if (moon.altitude > -0.5) {
    const p = cam.project(groundVector(moon))
    if (visible(p)) {
      const r = Math.max(9, moon.semidiameter * cam.scale)
      // Step a little way towards the Sun to see which side is lit.
      const toSun = nudge(moon, sun)
      const q = cam.project(toSun) ?? p
      drawMoon(ctx, p, r, phase.illuminated, Math.atan2(q.y - p.y, q.x - p.x), paint)
      label('Moon', p.x + r + 6, p.y, paint.text, '600 14px')
      drawn.push({ ...p, name: 'The Moon', what: `${phase.name.toLowerCase()}, ${Math.round(phase.illuminated * 100)}% lit`, at: moon, weight: -8 })
    }
  }

  for (const name of PLANETS) {
    const position = planetPosition(name, ms)
    const at = toHorizontal(position, observer, ms)
    if (at.altitude < 0 || position.magnitude + dimming(at.altitude) > Math.min(faintest, 6)) continue
    const p = cam.project(groundVector(at))
    if (!visible(p)) continue
    const r = Math.max(2.5, 4.4 - 0.45 * position.magnitude)
    ctx.fillStyle = paint[name]
    drawDisc(ctx, p, r + 1, 2)
    if (name === 'Saturn') ctx.fillRect(Math.round(p.x - r - 4), Math.round(p.y - 1), Math.round(2 * r + 8), 2)
    label(name, p.x + r + 5, p.y, paint.text, '600 14px')
    drawn.push({ ...p, name, what: 'a planet', at, weight: -5 })
  }

  if (night) {
    // Clusters, nebulae and galaxies need the sky to be properly dark.
    for (const target of sun.altitude < -12 ? targets : []) {
      if (!target.fixed || target.id === selected || !/^(M|NGC|ESO)/.test(target.id)) continue
      const at = whereIs(target, ms, observer)
      const p = at.altitude > 0 ? cam.project(groundVector(at)) : null
      if (!visible(p)) continue
      ctx.strokeStyle = paint.muted
      ctx.lineWidth = 1.25
      ctx.setLineDash([3, 2.5])
      ctx.beginPath()
      ctx.arc(p.x, p.y, 6, 0, 2 * Math.PI)
      ctx.stroke()
      ctx.setLineDash([])
      if (view.field < 75) label(target.name, p.x + 11, p.y, paint.muted, '400 13px')
      drawn.push({ ...p, name: target.name, what: target.gear === 'eyes' ? 'visible by eye' : `use ${target.gear === 'binoculars' ? 'binoculars' : 'a telescope'}`, at, weight: 0 })
    }
    for (const c of [...sky.constellations].sort((a, b) => a.rank - b.rank)) {
      if (c.rank > (view.field > 110 ? 1 : view.field > 60 ? 2 : 3)) continue
      const g = turn(c.label)
      const p = g[2] > 0.05 ? cam.project(g) : null
      if (visible(p)) label(c.name, p.x, p.y, paint.muted, '500 13px', 'center')
    }
    const labelled = view.field > 110 ? 0.5 : view.field > 60 ? 1.5 : 3
    for (const d of drawn) {
      if (d.what.startsWith('a star') && d.weight <= labelled) label(d.name, d.x + 8, d.y, paint.text, '400 13px')
    }
  }
  ctx.restore()

  // The horizon and compass points, just below it.
  ctx.strokeStyle = paint.muted
  ctx.lineWidth = 1.5
  ctx.stroke(dome)
  boxes.length = 0
  COMPASS.forEach((name, i) => {
    const p = cam.project(groundVector({ altitude: 0, azimuth: i * 45 }))
    if (!p) return
    // Push the letter outwards from the middle of the dome.
    const [dx, dy] = 'radius' in horizon ? [p.x - horizon.x, p.y - horizon.y] : [0, 1]
    const length = Math.hypot(dx, dy) || 1
    const x = p.x + (dx / length) * 19
    const y = Math.min(height - 11, p.y + (dy / length) * 19)
    if (x < 8 || x > width - 8 || y < 8) return
    ctx.font = `${name.length === 1 ? 600 : 400} 15px ${FONT}`
    ctx.textAlign = 'center'
    ctx.fillStyle = name.length === 1 ? paint.text : paint.muted
    ctx.fillText(name, x, y)
  })
  return drawn
}

const whereFrom = (g: Vector): Horizontal => ({
  altitude: Math.asin(g[2]) * (180 / Math.PI), azimuth: ((Math.atan2(g[1], g[0]) * 180) / Math.PI + 360) % 360,
})

/** A point one degree from `from` in the direction of `to`. */
function nudge(from: Horizontal, to: Horizontal): Vector {
  const a = groundVector(from)
  const b = groundVector(to)
  const share = 1 / Math.max(1, separation(from.azimuth, from.altitude, to.azimuth, to.altitude))
  const v = [0, 1, 2].map((i) => a[i]! + (b[i]! - a[i]!) * share)
  const length = Math.hypot(...v) || 1
  return [v[0]! / length, v[1]! / length, v[2]! / length]
}

function drawMoon(ctx: CanvasRenderingContext2D, { x, y }: Point, r: number, lit: number, angle: number, paint: typeof NORMAL): void {
  const size = Math.max(2, Math.round(r / 7))
  const n = Math.ceil(r / size)
  for (let j = -n; j < n; j++) {
    for (let i = -n; i < n; i++) {
      const u = ((i + 0.5) * size) / r
      const v = ((j + 0.5) * size) / r
      if (Math.hypot(u, v) > 1) continue
      // Turn so that sunlight comes from the right.
      const lights = isLit(u * Math.cos(angle) + v * Math.sin(angle), v * Math.cos(angle) - u * Math.sin(angle), lit)
      ctx.fillStyle = !lights ? paint.moonDark : r > 20 && isSea(u, v) ? paint.moonSea : paint.moonLit
      ctx.fillRect(Math.round(x) + i * size, Math.round(y) + j * size, size, size)
    }
  }
}

/** A disc made of square pixels, in the current colour. */
function drawDisc(ctx: CanvasRenderingContext2D, { x, y }: Point, r: number, size: number): void {
  const n = Math.max(1, Math.round(r / size))
  for (let j = -n; j < n; j++) {
    const half = Math.max(1, Math.round(Math.sqrt(n * n - (j + 0.5) ** 2)))
    ctx.fillRect(Math.round(x) - half * size, Math.round(y) + j * size, 2 * half * size, size)
  }
}

/** Faint stars are single pixels. Brighter ones grow into little crosses. */
function drawStar(ctx: CanvasRenderingContext2D, { x, y }: Point, r: number): void {
  const block = (w: number, h: number) => ctx.fillRect(x - w / 2, y - h / 2, w, h)
  if (r < 2) return block(1.8 * r, 1.8 * r)
  block(1.8 * r, 1.8 * r)
  block(3.2 * r, 0.8 * r)
  block(0.8 * r, 3.2 * r)
  if (r > 4) {
    block(4.8 * r, 0.35 * r)
    block(0.35 * r, 4.8 * r)
  }
}
