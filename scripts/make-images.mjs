/** Draws the app icons, the stars behind the page and the preview image for shared links. */
import { readFile, writeFile } from 'node:fs/promises'
import { stripTypeScriptTypes } from 'node:module'
import { chromium } from '@playwright/test'
import sharp from 'sharp'

const svg = await readFile('public/favicon.svg', 'utf8')
// Phones crop "maskable" icons to their own shape, so keep the art well inside.
const maskable = svg.replace('viewBox="0 0 16 16"', 'viewBox="-4 -4 24 24"').replace('<rect width="16" height="16"', '<rect x="-4" y="-4" width="24" height="24"')

const png = (source, size, file) =>
  sharp(Buffer.from(source), { density: 72 * Math.ceil(size / 16) }).resize(size, size, { kernel: 'nearest' }).png().toFile(`public/${file}`)
await Promise.all([
  png(svg, 32, 'favicon-32.png'),
  png(svg, 192, 'icon-192.png'),
  png(svg, 512, 'icon-512.png'),
  png(maskable, 512, 'icon-maskable-512.png'),
  png(svg, 180, 'apple-touch-icon.png'),
])


// A tile of faint stars. They sit behind text, so they stay dim, and none is close to another.
let seed = 7
const random = (n) => (seed = (seed * 48271) % 2147483647) % n
const placed = []
while (placed.length < 80) {
  const [x, y] = [random(300), random(307)]
  if (placed.every(([a, b]) => Math.hypot(x - a, y - b) > 14)) placed.push([x, y])
}
const stars = placed.map(([x, y]) => `M${x * 4} ${y * 4}h4v4h-4z`).join('')
await writeFile('public/stars.svg', `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1228" shape-rendering="crispEdges"><path fill="#1d2b27" d="${stars}"/></svg>\n`)

const embed = async (family, file) => `@font-face { font-family: ${family}; src: url(data:font/woff2;base64,${await readFile(`node_modules/${file}`, 'base64')}); font-weight: 100 900 }`
const code = stripTypeScriptTypes(await readFile('src/ui/pixels.ts', 'utf8')).replaceAll('export ', '')
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } })
await page.setContent(`<style>
  ${await embed('Pixel', '@fontsource-variable/handjet/files/handjet-latin-wght-normal.woff2')}
  ${await embed('Body', '@fontsource/chakra-petch/files/chakra-petch-latin-600-normal.woff2')}
  body { margin: 0; height: 630px; color: #f0f7e8; position: relative; overflow: hidden }
  canvas { position: absolute; inset: 0; width: 100%; height: 100%; image-rendering: pixelated }
  h1 { position: absolute; left: 80px; top: 64px; margin: 0; font: 700 168px/.86 Pixel }
  p { position: absolute; left: 84px; top: 372px; margin: 0; font: 600 34px Body }
  span { color: #b9e986 }
</style><canvas width="240" height="126"></canvas><h1>Clearest<br><span>Night</span></h1><p>Know which night to go stargazing</p>
<script>${code}
paintScene(document.querySelector('canvas').getContext('2d'), 240, 126, { cloud: 20, red: false, quiet: [14, 150] })</script>`)
await page.evaluate(() => document.fonts.ready)
await writeFile('public/preview.png', await sharp(await page.screenshot()).png({ palette: true }).toBuffer())
await browser.close()
