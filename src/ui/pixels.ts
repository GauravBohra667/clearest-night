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
  dusk: ['#09080b', '#1c0f15', '#3c181f', '#702a27', '#ad452c', '#e27a35'],
  faint: '#3f3539', star: '#fff4e0', gold: '#ffd166', ice: '#6fd3c1', ember: '#ff7a4d',
  planet: ['#17413f', '#2b7a72', '#4fb3a4', '#8fe8d8'], ring: '#ffe2a8',
  hill: '#2b1219', cloud: '#4a2b30', cloudTop: '#7d4a45', torch: '#ff3b30',
}
const RED: typeof NORMAL = {
  dusk: ['#000000', '#120000', '#260000', '#420000', '#620000', '#860000'],
  faint: '#3a0000', star: '#ff0000', gold: '#ff0000', ice: '#c00000', ember: '#e00000',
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

/** How far the glow of dusk reaches above the ground, in cells. */
export const GLOW = 40

/** Paint the scene, one canvas pixel per cell. */
export function paintScene(ctx: CanvasRenderingContext2D, width: number, height: number, options: SceneOptions): void {
  const { cloud, red, ground = 0, planet = true, quiet = [0, 0], quietAbove = GLOW } = options
  const paint = red ? RED : NORMAL
  const next = random(20270102)
  const base = height - ground
  const dot = (x: number, y: number, colour: string, w = 1, h = 1) => {
    ctx.fillStyle = colour
    ctx.fillRect(Math.round(x), Math.round(y), w, h)
  }
  const sprite = (rows: string[], x: number, bottom: number, colours: Record<string, string>) =>
    rows.forEach((row, j) => [...row].forEach((mark, i) => colours[mark] && dot(x + i, bottom - rows.length + j, colours[mark])))

  dot(0, 0, paint.dusk[0]!, width, height)

  // Dusk, in a few flat colours mixed by a dot pattern rather than blended.
  for (let y = Math.max(0, base - GLOW); y < base; y++) {
    const level = ((y - base + GLOW) / GLOW) ** 1.25 * (paint.dusk.length - 1)
    for (let x = 0; x < width; x++) {
      const step = Math.floor(level) + (level % 1 > threshold(x, y) ? 1 : 0)
      if (step > 0) dot(x, y, paint.dusk[Math.min(step, paint.dusk.length - 1)]!)
    }
  }

  const stars = Math.round((width * height) / 150)
  for (let i = 0; i < stars; i++) {
    const x = Math.floor(next() * width)
    const y = Math.floor(next() * (base - 12))
    const size = next()
    const hue = next()
    if (x > quiet[0] && x < quiet[1] && y < base - quietAbove) {
      if (hue < 0.5) dot(x, y, paint.faint)
      continue
    }
    if (size < 0.62) { dot(x, y, paint.faint); continue }
    const colour = hue < 0.6 ? paint.star : hue < 0.78 ? paint.gold : hue < 0.9 ? paint.ice : paint.ember
    dot(x, y, colour)
    if (y > base - 26) continue
    if (size > 0.93) {
      dot(x - 1, y, colour, 3, 1)
      dot(x, y - 1, colour, 1, 3)
    }
    if (size > 0.985) {
      dot(x - 3, y, colour, 7, 1)
      dot(x, y - 3, colour, 1, 7)
    }
  }

  // Two rows of hills. The near one is the page's own colour, so the scene runs into the page.
  // They open up around the stargazer, who stands on a rise of their own against the glow.
  const spot = Math.round(width * 0.27)
  const rise = (x: number) => Math.exp(-(((x - spot - 14) / 26) ** 2))
  const far = (x: number) => (10 + 4 * Math.sin(x / 23 + 1) + 2.5 * Math.sin(x / 9)) * (1 - 0.7 * rise(x))
  const near = (x: number) => 5 + 3 * Math.sin(x / 31 + 4) + 1.6 * Math.sin(x / 11 + 2) + 5 * rise(x)

  if (planet) {
    const r = width < 200 ? 11 : 15
    const cx = Math.round(width * (width < 200 ? 0.77 : 0.8))
    const cy = base - r - 4
    // The ring is a flat circle seen at a slant: behind the planet above, in front below.
    const ring = (front: boolean) => {
      for (let y = -r - 8; y <= r + 8; y++) for (let x = -r - 14; x <= r + 14; x++) {
        const u = x * 0.94 - y * 0.34
        const v = (x * 0.34 + y * 0.94) * 4.2
        const d = Math.hypot(u, v)
        if (d > r + 5 && d < r + 12 && Math.floor(d - r) !== 8 && v > 0 === front) dot(cx + x, cy + y, d < r + 8 ? paint.ring : paint.gold)
      }
    }
    ring(false)
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
      if (Math.hypot(x, y) > r + 0.3) continue
      const light = 1.55 - (x * 0.75 + y * 0.55) / r * 1.35 + (Math.floor((y + x * 0.3) / 4) % 2 === 0 ? 0.35 : 0)
      const shade = Math.floor(light) + (light % 1 > threshold(x + r, y + r) ? 1 : 0)
      dot(cx + x, cy + y, paint.planet[Math.max(0, Math.min(3, shade))]!)
    }
    ring(true)
  }

  // One cloud for about every 20% of cover in the best hours.
  const clouds = Math.round(cloud / 20)
  for (let i = 0; i < clouds; i++) {
    const w = 16 + Math.floor(next() * 14)
    const x = ((i + 0.25 + next() * 0.4) / clouds) * width - w / 2
    const y = base - 32 + Math.floor(next() * 12)
    dot(x + 4, y - 4, paint.cloudTop, Math.floor(w * 0.35), 1)
    dot(x + 3, y - 3, paint.cloud, Math.floor(w * 0.45), 2)
    dot(x + 1, y - 2, paint.cloudTop, w - 6, 1)
    dot(x, y - 1, paint.cloud, w, 2)
    dot(x + 3, y + 1, paint.cloud, w - 8, 1)
  }

  for (let x = 0; x < width; x++) {
    dot(x, base - far(x), paint.hill, 1, height)
    dot(x, base - near(x), paint.dusk[0]!, 1, height)
  }
  const black = { '#': paint.dusk[0]! }
  const stand = (x: number, w: number) => base - near(x + w / 2) + 2
  for (let x = 4; x < width; x += 9 + Math.floor(next() * 26)) {
    if (x > spot - 12 && x < spot + 36) continue
    sprite(PINE.slice(next() < 0.4 ? 3 : 0), x, stand(x, 7), black)
  }
  sprite(STARGAZER, spot, stand(spot, 9), { ...black, T: paint.torch })
  const camp = spot + 24
  sprite(TENT, camp, stand(camp, 11), { ...black, y: paint.gold, o: paint.ember })
}
