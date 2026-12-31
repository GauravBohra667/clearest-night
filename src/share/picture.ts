/** Paints the summary picture people can send to friends. */
import { ARC, arcCells, paintScene } from '../ui/pixels'
import { sharedName, type Plan } from './plan'

export const PICTURE = { width: 1200, height: 630 }

const PIXEL = `'Handjet Variable', 'Chakra Petch', monospace`
const BODY = `'Chakra Petch', system-ui, sans-serif`
const TEXT = '#f0f7e8'
const MUTED = '#abc2b6'
const STAR = '#b9e986'
const LINE = '#2a3f38'

/** Break text into lines that fit, ending with "…" if there are too many. */
export function wrap(text: string, fits: (line: string) => boolean, most: number): string[] {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(' ')) {
    const longer = line ? `${line} ${word}` : word
    if (!line || fits(longer)) line = longer
    else {
      lines.push(line)
      line = word
    }
  }
  if (line) lines.push(line)
  if (lines.length <= most) return lines
  let last = lines[most - 1]!
  while (last && !fits(`${last}…`)) last = last.slice(0, -1).trimEnd()
  return [...lines.slice(0, most - 1), `${last}…`]
}

export function drawPicture(ctx: CanvasRenderingContext2D, plan: Plan, host: string): void {
  const { width, height } = PICTURE
  const write = (text: string, x: number, y: number, font: string, colour: string, room: number, most = 1, leading = 0) => {
    ctx.font = font
    ctx.fillStyle = colour
    const lines = wrap(text, (line) => ctx.measureText(line).width <= room, most)
    lines.forEach((line, i) => ctx.fillText(line, x, y + i * leading))
    return y + (lines.length - 1) * leading
  }

  // The app's pixel scene, painted small and blown up, with plain ground at the bottom for the small print.
  const size = 5
  const scene = document.createElement('canvas')
  scene.width = width / size
  scene.height = height / size
  paintScene(scene.getContext('2d')!, scene.width, scene.height, {
    cloud: plan.cloud, red: false, planet: false, ground: 19, quiet: [12, scene.width - 12], quietAbove: 18,
  })
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(scene, 0, 0, width, height)
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'

  const left = 72
  const room = 660
  write(sharedName(plan.place), left, 86, `600 34px ${BODY}`, TEXT, room)
  write(plan.place.region, left, 122, `400 25px ${BODY}`, MUTED, room)
  // The day, then the times, so the times never split across lines.
  const [day, hours] = plan.headline.split(', ') as [string, string]
  write(`${day},`, left, 204, `700 92px ${PIXEL}`, TEXT, room)
  write(hours, left, 284, `700 92px ${PIXEL}`, STAR, room)
  write(plan.longDate, left, 330, `600 28px ${BODY}`, TEXT, room)
  write(plan.detail, left, 368, `400 26px ${BODY}`, TEXT, room, 4, 34)

  // The score, as the same arc the app uses.
  const cell = 9
  const x = 960
  const top = 92
  const { lit, unlit } = arcCells(plan.score)
  for (const [cells, colour] of [[unlit, LINE], [lit, STAR]] as const) {
    ctx.fillStyle = colour
    for (const [i, j] of cells) ctx.fillRect(x + (i - ARC.width / 2) * cell, top + j * cell, cell, cell)
  }
  ctx.textAlign = 'center'
  write(String(plan.score), x, 248, `700 142px ${PIXEL}`, TEXT, 300)
  write('out of 100', x, 286, `400 25px ${BODY}`, MUTED, 300)
  write(plan.rating, x, 330, `700 46px ${PIXEL}`, STAR, 300)
  write(plan.confidence.split('. ')[0]!, x, 364, `400 25px ${BODY}`, MUTED, 300)

  ctx.textAlign = 'left'
  write(`${plan.forecastFrom} It may change.`, left, height - 54, `400 22px ${BODY}`, MUTED, 780)
  write('Weather data by Open-Meteo.com', left, height - 24, `400 22px ${BODY}`, MUTED, 780)
  ctx.textAlign = 'right'
  write(host, width - left, height - 36, `700 34px ${PIXEL}`, TEXT, 330)
}
