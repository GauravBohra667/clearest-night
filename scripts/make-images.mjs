/** Draws the app icons and the preview image for shared links. */
import { readFile, writeFile } from 'node:fs/promises'
import { chromium } from '@playwright/test'
import sharp from 'sharp'

const svg = await readFile('public/favicon.svg', 'utf8')
const square = svg.replace(' rx="7"', '')
// Phones crop "maskable" icons to their own shape, so keep the art well inside.
const maskable = square.replace('viewBox="0 0 32 32"', 'viewBox="-6 -6 44 44"').replace('<rect width="32" height="32"', '<rect x="-6" y="-6" width="44" height="44"')

const png = (source, size, file) =>
  sharp(Buffer.from(source), { density: 72 * Math.ceil(size / 32) }).resize(size, size).png().toFile(`public/${file}`)
await Promise.all([
  png(svg, 32, 'favicon-32.png'),
  png(svg, 192, 'icon-192.png'),
  png(svg, 512, 'icon-512.png'),
  png(maskable, 512, 'icon-maskable-512.png'),
  png(square, 180, 'apple-touch-icon.png'),
])

const font = await readFile('node_modules/@fontsource-variable/figtree/files/figtree-latin-wght-normal.woff2', 'base64')
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } })
await page.setContent(`<style>
  @font-face { font-family: F; src: url(data:font/woff2;base64,${font}); font-weight: 300 900 }
  body { margin: 0; height: 630px; background: #0b1426; color: #eef1f7; font-family: F; position: relative; overflow: hidden }
  .brand { position: absolute; left: 80px; top: 64px; display: flex; gap: 20px; align-items: center; font-size: 36px; font-weight: 600 }
  .brand svg { width: 64px }
  h1 { position: absolute; left: 80px; top: 176px; margin: 0; width: 900px; font-size: 88px; line-height: 1.05; letter-spacing: -.022em; font-weight: 600 }
  .sky { position: absolute; left: 80px; right: 80px; bottom: 76px; height: 92px; border-radius: 10px; overflow: hidden; background: #7595c2 }
  .sky i { position: absolute; top: 0; bottom: 0 }
</style>
<div class="brand">${svg}Clearest Night</div>
<h1>Know which night to go stargazing</h1>
<div class="sky"><i style="inset-inline:9%;background:#4f6d9d"></i><i style="inset-inline:14%;background:#34497a"></i><i style="inset-inline:20%;background:#1f2f57"></i><i style="inset-inline:26%;background:#050a14;border-bottom:6px solid #f2b866;box-sizing:border-box"></i></div>`)
await page.evaluate(() => document.fonts.ready)
await writeFile('public/preview.png', await sharp(await page.screenshot()).png({ palette: true }).toBuffer())
await browser.close()
