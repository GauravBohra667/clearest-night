/** Pixel art: the scene behind the answer, and the shapes other parts share. No imports, so scripts can use it too. */

export type Cell = [x: number, y: number]

/** One SVG path for a set of square cells. */
export const cellPath = (cells: Cell[]): string => cells.map(([x, y]) => `M${x} ${y}h1v1h-1z`).join('')

export const ARC = { width: 36, height: 18 }

/** The score as an arc of blocks from horizon to horizon, split into lit and unlit. */
export function arcCells(score: number): { lit: Cell[]; unlit: Cell[] } {
  const lit: Cell[] = []
  const unlit: Cell[] = []
  for (let y = 0; y < ARC.height; y++) {
    for (let x = 0; x < ARC.width; x++) {
      const dx = x + 0.5 - ARC.width / 2
      const dy = ARC.height - y - 0.5
      const distance = Math.hypot(dx, dy)
      if (distance > 18 || distance < 15.2) continue
      const share = 1 - Math.atan2(dy, dx) / Math.PI
      ;(share * 100 <= score ? lit : unlit).push([x, y])
    }
  }
  return { lit, unlit }
}

/** Cells along the arc in order, in groups, so it can fill up block by block. */
export function arcSteps(cells: Cell[], size: number): Cell[][] {
  const along = ([x, y]: Cell) => -Math.atan2(ARC.height - y - 0.5, x + 0.5 - ARC.width / 2)
  const sorted = [...cells].sort((a, b) => along(a) - along(b))
  return Array.from({ length: Math.ceil(sorted.length / size) }, (_, i) => sorted.slice(i * size, (i + 1) * size))
}

/** The Moon's largest dark plains, as seen from the north: x, y and radius, with the disc's radius as 1. */
const SEAS: Array<[number, number, number]> = [
  [-0.3, -0.5, 0.27], [0.22, -0.42, 0.17], [0.42, -0.12, 0.2], [-0.62, -0.08, 0.27], [-0.22, 0.36, 0.2], [0.74, -0.27, 0.1], [0.64, 0.12, 0.13],
]

export const isSea = (x: number, y: number): boolean => SEAS.some(([sx, sy, r]) => Math.hypot(x - sx, y - sy) < r)

/** Is this spot lit, when sunlight comes from the right? The disc's radius is 1. */
export const isLit = (x: number, y: number, illuminated: number): boolean =>
  x > (1 - 2 * illuminated) * Math.sqrt(Math.max(0, 1 - y * y))

/** Repeatable random numbers, so the scene is the same each time. */
function random(seed: number): () => number {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((n) => (n + 0.5) / 16)
const threshold = (x: number, y: number) => BAYER[(y & 3) * 4 + (x & 3)]!

const NORMAL = {
  glow: ['#060b0a', '#0a1d19', '#0f382e', '#175a45', '#2e8a60', '#86cc7f'],
  faint: '#25352f', star: '#f0f7e8', lime: '#b9e986', pink: '#f0a3b4', ember: '#ff7a4d',
  planet: ['#5b2440', '#96405f', '#d2708a', '#f7b3bd'], ring: '#f6ecc0',
  hill: '#0b2620', cloud: '#214a40', cloudTop: '#3f7763', torch: '#ff3b30',
}
const RED: typeof NORMAL = {
  glow: ['#000000', '#120000', '#260000', '#420000', '#620000', '#860000'],
  faint: '#3a0000', star: '#ff0000', lime: '#ff0000', pink: '#c00000', ember: '#e00000',
  planet: ['#2a0000', '#5a0000', '#8a0000', '#b80000'], ring: '#e00000',
  hill: '#1a0000', cloud: '#3a0000', cloudTop: '#5a0000', torch: '#ff0000',
}

const STARGAZER = [
  '...............###',
  '.............####.',
  '...........#####..',
  '..###....#####....',
  '.#####..#####.....',
  '.###T#.####.......',
  '..###.###.........',
  '.######.#.........',
  '.######.#.........',
  '.#####.###........',
  '.#####.#.#........',
  '.##.##.#.#........',
  '.##.##.#..#.......',
  '.##.##.#..#.......',
]
const PINE = ['...#...', '..###..', '..###..', '.#####.', '..###..', '.#####.', '#######', '..###..', '.#####.', '#######', '...#...']
const TENT = ['.....#.....', '....yyy....', '...yyoyy...', '..yyyoyyy..', '.yyyooyyyy.', 'yyyyooyyyyy']

export interface SceneOptions {
  /** Cloud in the best hours, 0 to 100. The scene shows about as much. */
  cloud: number
  red: boolean
  /** Rows of plain ground kept at the bottom. */
  ground?: number
  planet?: boolean
  /** Columns between these get only faint stars, so text over them stays easy to read. */
  quiet?: [number, number]
  /** How far down that goes: this many rows above the ground. */
  quietAbove?: number
}

/** How far the glow reaches above the ground, in cells. */
export const GLOW = 40

type Paint = CanvasRenderingContext2D

export interface Scene {
  /** What never moves, behind everything. */
  back: (ctx: Paint) => void
  /** Stars, planet and clouds at a time in seconds. With no time, a still picture. */
  moving: (ctx: Paint, time?: number) => void
  /** Hills, trees and the camp, with nothing behind them. */
  front: (ctx: Paint) => void
  /** Small movements in the camp and trees. */
  life: (ctx: Paint, time: number) => void
}

/** Lay out the scene once. The parts can then be painted as often as needed, one canvas pixel per cell. */
export function planScene(width: number, height: number, options: SceneOptions): Scene {
  const { cloud, red, ground = 0, planet = true, quiet = [0, 0], quietAbove = GLOW } = options
  const paint = red ? RED : NORMAL
  const next = random(20270102)
  const base = height - ground
  let ctx: Paint
  const dot = (x: number, y: number, colour: string, w = 1, h = 1) => {
    ctx.fillStyle = colour
    ctx.fillRect(Math.round(x), Math.round(y), w, h)
  }
  const sprite = (rows: string[], x: number, bottom: number, colours: Record<string, string>) =>
    rows.forEach((row, j) => [...row].forEach((mark, i) => colours[mark] && dot(x + i, bottom - rows.length + j, colours[mark])))

  const faint: Cell[] = []
  const bright: Array<{ x: number; y: number; arm: number; colour: string; phase: number; period: number }> = []
  const stars = Math.round((width * height) / 150)
  for (let i = 0; i < stars; i++) {
    const x = Math.floor(next() * width)
    const y = Math.floor(next() * (base - 12))
    const size = next()
    const hue = next()
    if (x > quiet[0] && x < quiet[1] && y < base - quietAbove) {
      if (hue < 0.5) faint.push([x, y])
    } else if (size < 0.62) {
      faint.push([x, y])
    } else {
      const colour = hue < 0.6 ? paint.star : hue < 0.78 ? paint.lime : hue < 0.9 ? paint.pink : paint.ember
      const arm = y > base - 26 || size <= 0.93 ? 0 : size > 0.985 ? 3 : 1
      bright.push({ x, y, arm, colour, phase: ((x * 37 + y * 91) % 100) / 100, period: 3 + ((x * 13 + y * 7) % 50) / 10 })
    }
  }

  // One cloud for about every 20% of cover in the best hours.
  const count = Math.round(cloud / 20)
  const clouds = Array.from({ length: count }, (_, i) => {
    const w = 16 + Math.floor(next() * 14)
    return { w, x: ((i + 0.25 + next() * 0.4) / count) * width - w / 2, y: base - 32 + Math.floor(next() * 12), speed: 0.5 + (w % 5) / 10 }
  })

  // Two rows of hills. The near one is the page's own colour, so the scene runs into the page.
  // They open up around the stargazer, who stands on a rise of their own against the glow.
  const spot = Math.round(width * 0.27)
  const camp = spot + 24
  const rise = (x: number) => Math.exp(-(((x - spot - 14) / 26) ** 2))
  const far = (x: number) => (10 + 4 * Math.sin(x / 23 + 1) + 2.5 * Math.sin(x / 9)) * (1 - 0.7 * rise(x))
  const near = (x: number) => 5 + 3 * Math.sin(x / 31 + 4) + 1.6 * Math.sin(x / 11 + 2) + 5 * rise(x)
  const stand = (x: number, w: number) => base - near(x + w / 2) + 2
  const pines: Array<{ x: number; short: boolean }> = []
  for (let x = 4; x < width; x += 9 + Math.floor(next() * 26)) {
    if (x <= spot - 12 || x >= spot + 36) pines.push({ x, short: next() < 0.4 })
  }

  const r = width < 200 ? 11 : 15
  const cx = Math.round(width * (width < 200 ? 0.77 : 0.8))
  const cy = base - r - 4

  /** Paint an area round the planet, joining neighbours of one colour into a single block. */
  function around(wide: number, tall: number, colourAt: (x: number, y: number) => string | null) {
    const runs: Array<[x: number, y: number, w: number, colour: string]> = []
    for (let y = -tall; y <= tall; y++) {
      let from = -wide
      let colour = colourAt(from, y)
      for (let x = -wide + 1; x <= wide + 1; x++) {
        const here = x > wide ? null : colourAt(x, y)
        if (here === colour && x <= wide) continue
        if (colour) runs.push([cx + from, cy + y, x - from, colour])
        from = x
        colour = here
      }
    }
    return runs
  }
  // The ring is a flat circle seen at a slant: behind the planet above, in front below.
  const half = (front: boolean) => around(r + 14, r + 8, (x, y) => {
    const u = x * 0.94 - y * 0.34
    const v = (x * 0.34 + y * 0.94) * 4.2
    const d = Math.hypot(u, v)
    return d > r + 5 && d < r + 12 && Math.floor(d - r) !== 8 && v > 0 === front ? (d < r + 8 ? paint.ring : paint.lime) : null
  })
  const [ringBehind, ringInFront] = [half(false), half(true)]
  const paintRuns = (runs: ReturnType<typeof around>) => runs.forEach(([x, y, w, colour]) => dot(x, y, colour, w))

  /** Storms carried round as the planet turns: longitude, height on the disc, and size. */
  const storms = [[0, -4, 4], [2.2, 5, 3], [4.1, -8, 2.5]].map(([angle, y, size]) => ({ angle: angle!, y: (y! * r) / 15, size: (size! * r) / 15 }))
  function globe(time?: number) {
    const marks = time === undefined ? [] : storms.flatMap(({ angle, y, size }) => {
      const turn = angle + time * 0.3
      return Math.cos(turn) > 0.1 ? [{ x: Math.sin(turn) * Math.sqrt(r * r - y * y), y, wide: size * 1.5 * Math.cos(turn), tall: size * 0.7 }] : []
    })
    paintRuns(around(r, r, (x, y) => {
      if (Math.hypot(x, y) > r + 0.3) return null
      const storm = marks.some((m) => ((x - m.x) / m.wide) ** 2 + ((y - m.y) / m.tall) ** 2 < 1)
      const light = 1.55 - (x * 0.75 + y * 0.55) / r * 1.35 + (Math.floor((y + x * 0.3) / 4) % 2 === 0 ? 0.35 : 0) - (storm ? 0.9 : 0)
      const shade = Math.floor(light) + (light % 1 > threshold(x + r, y + r) ? 1 : 0)
      return paint.planet[Math.max(0, Math.min(3, shade))]!
    }))
  }

  /** The planet's own little moon, going round just outside the ring. */
  function moonlet(time: number, front: boolean) {
    const u = Math.cos(time * 0.45) * (r + 15)
    const v = (Math.sin(time * 0.45) * (r + 15)) / 4.2
    if (v > 0 !== front) return
    const x = cx + Math.round(u * 0.94 + v * 0.34)
    const y = cy + Math.round(v * 0.94 - u * 0.34)
    dot(x - 1, y, paint.star, 3, 1)
    dot(x, y - 1, paint.star, 1, 3)
    dot(x + 1, y + 1, paint.pink)
  }

  /** One shooting star every few seconds, kept to the edges or low down so it doesn't cross the words. */
  function shootingStar(time: number) {
    const turn = Math.floor(time / 8)
    const step = Math.floor(((time % 8) - 3) * 12)
    const length = 13
    if (step < 0 || step >= length) return
    const luck = random(turn + 1)
    const margin = quiet[0]
    const side = margin > 46 && turn % 2 === 0
    const [dx, dy] = side ? [2.4, 1.8] : [3.4, 1]
    const x = side ? (luck() < 0.5 ? margin - 6 : width - 6) : width * (0.4 + luck() * 0.5)
    const y = side ? 14 + luck() * Math.max(0, base - 100) : base - 38 + luck() * 6
    const tail = [paint.star, paint.star, paint.lime, paint.lime, paint.faint, paint.faint]
    for (let i = tail.length - 1; i >= 0; i--) {
      if (step - i / 2 >= 0) dot(x - (step - i / 2) * dx, y + (step - i / 2) * dy, tail[i]!, i < 2 ? 2 : 1, i < 2 ? 2 : 1)
    }
  }

  function back(on: Paint) {
    ctx = on
    dot(0, 0, paint.glow[0]!, width, height)
    // The glow, in a few flat colours mixed by a dot pattern rather than blended.
    for (let y = Math.max(0, base - GLOW); y < base; y++) {
      const level = ((y - base + GLOW) / GLOW) ** 1.25 * (paint.glow.length - 1)
      for (let x = 0; x < width; x++) {
        const step = Math.floor(level) + (level % 1 > threshold(x, y) ? 1 : 0)
        if (step > 0) dot(x, y, paint.glow[Math.min(step, paint.glow.length - 1)]!)
      }
    }
    for (const [x, y] of faint) dot(x, y, paint.faint)
  }

  function moving(on: Paint, time?: number) {
    ctx = on
    for (const { x, y, arm, colour, phase, period } of bright) {
      // Each star dims in two steps, at its own pace.
      const beat = time === undefined ? 0 : (time / period + phase) % 1
      const reach = beat > 0.7 ? Math.min(arm, beat > 0.8 && beat < 0.9 ? 0 : 1) : arm
      dot(x, y, beat > 0.8 && beat < 0.9 ? paint.faint : colour)
      if (reach > 0) {
        dot(x - reach, y, colour, reach * 2 + 1, 1)
        dot(x, y - reach, colour, 1, reach * 2 + 1)
      }
    }
    if (time !== undefined) {
      shootingStar(time)
      // A satellite: a steady dot that takes half a minute to cross.
      const along = ((time + 20) % 45) / 32
      if (along < 1) dot(along * width, base - 30 - 7 * Math.sin(along * Math.PI), paint.star)
    }
    if (planet) {
      if (time !== undefined) moonlet(time, false)
      paintRuns(ringBehind)
      globe(time)
      paintRuns(ringInFront)
      if (time !== undefined) moonlet(time, true)
    }
    for (const { w, x: start, y, speed } of clouds) {
      // Drifting off one side brings it back on the other, so the number stays the same.
      const x = time === undefined ? start : ((start + w + time * speed) % (width + w)) - w
      dot(x + 4, y - 4, paint.cloudTop, Math.floor(w * 0.35), 1)
      dot(x + 3, y - 3, paint.cloud, Math.floor(w * 0.45), 2)
      dot(x + 1, y - 2, paint.cloudTop, w - 6, 1)
      dot(x, y - 1, paint.cloud, w, 2)
      dot(x + 3, y + 1, paint.cloud, w - 8, 1)
    }
  }

  const black = { '#': paint.glow[0]! }
  function front(on: Paint) {
    ctx = on
    for (let x = 0; x < width; x++) {
      dot(x, base - far(x), paint.hill, 1, height)
      dot(x, base - near(x), paint.glow[0]!, 1, height)
    }
    for (const { x, short } of pines) sprite(PINE.slice(short ? 3 : 0), x, stand(x, 7), black)
    sprite(STARGAZER, spot, stand(spot, 9), { ...black, T: paint.torch })
    sprite(TENT, camp, stand(camp, 11), { ...black, y: paint.lime, o: paint.ember })
  }

  const owl = pines.find(({ x, short }) => !short && x > camp + 20)
  function life(on: Paint, time: number) {
    ctx = on
    // The lamp in the tent flickers.
    if (Math.sin(time * 5) + Math.sin(time * 3.1) > 0.7) sprite(TENT, camp, stand(camp, 11), { o: paint.ring })
    // An owl in one of the pines opens its eyes now and then, and blinks.
    const watch = time % 11
    if (owl && watch > 4 && watch < 9 && !(watch > 6 && watch < 6.3)) {
      const y = Math.round(stand(owl.x, 7)) - 7
      dot(owl.x + 2, y, paint.lime)
      dot(owl.x + 4, y, paint.lime)
    }
  }

  return { back, moving, front, life }
}

/** Paint the whole scene as a still picture. */
export function paintScene(ctx: Paint, width: number, height: number, options: SceneOptions): void {
  const { back, moving, front } = planScene(width, height, options)
  back(ctx)
  moving(ctx)
  front(ctx)
}
