/** Paints the summary picture people can send to friends. */
import { sharedName, type Plan } from './plan'

export const PICTURE = { width: 1200, height: 630 }

const FONT = `'Figtree Variable', system-ui, sans-serif`
const TEXT = '#eef1f7'
const MUTED = '#adb8cc'
const AMBER = '#f2b866'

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
    ctx.font = `${font} ${FONT}`
    ctx.fillStyle = colour
    const lines = wrap(text, (line) => ctx.measureText(line).width <= room, most)
    lines.forEach((line, i) => ctx.fillText(line, x, y + i * leading))
    return y + (lines.length - 1) * leading
  }
  ctx.fillStyle = '#0b1426'
  ctx.fillRect(0, 0, width, height)
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'

  const left = 72
  const room = 660
  write(sharedName(plan.place), left, 104, '600 36px', TEXT, room)
  write(plan.place.region, left, 144, '400 26px', MUTED, room)
  // The day, then the times, so the times never split across lines.
  const [day, hours] = plan.headline.split(', ') as [string, string]
  write(`${day},`, left, 226, '600 64px', TEXT, room)
  let y = write(hours, left, 296, '600 64px', TEXT, room)
  y = write(plan.longDate, left, y + 48, '500 30px', AMBER, room)
  write(plan.detail, left, y + 54, '400 28px', TEXT, room, 4, 38)

  // The score, as the same arc the app uses.
  const x = 960
  const middle = 300
  ctx.lineWidth = 20
  ctx.lineCap = 'round'
  const arc = (share: number, colour: string) => {
    ctx.strokeStyle = colour
    ctx.beginPath()
    ctx.arc(x, middle, 160, Math.PI, Math.PI * (1 + share))
    ctx.stroke()
  }
  arc(1, '#2a3a5a')
  if (plan.score > 0) arc(plan.score / 100, AMBER)
  ctx.textAlign = 'center'
  write(String(plan.score), x, middle, '600 116px', TEXT, 300)
  write('out of 100', x, middle + 42, '400 26px', MUTED, 300)
  write(plan.rating, x, middle + 88, '600 34px', TEXT, 300)
  write(plan.confidence.split('. ')[0]!, x, middle + 128, '400 26px', MUTED, 300)

  ctx.textAlign = 'left'
  ctx.fillStyle = '#2a3a5a'
  ctx.fillRect(left, height - 104, width - 2 * left, 1)
  write(`${plan.forecastFrom} It may change.`, left, height - 66, '400 23px', MUTED, 780)
  write('Weather data by Open-Meteo.com', left, height - 34, '400 23px', MUTED, 780)
  ctx.textAlign = 'right'
  write(host, width - left, height - 56, '600 23px', TEXT, 270)
}
