/** Saves screenshots for the README. Needs `npm run preview` running. */
import { mkdir } from 'node:fs/promises'
import { chromium } from '@playwright/test'

const [url = 'http://localhost:4173', folder = 'docs', size] = process.argv.slice(2)
await mkdir(folder, { recursive: true })
const browser = await chromium.launch()
await Promise.all(
  [['desktop', 1440, 900], ['mobile', 390, 844]].map(async ([name, width, height]) => {
    const page = await browser.newPage({ viewport: { width, height }, locale: 'en-GB', timezoneId: 'Europe/London', deviceScaleFactor: name === 'mobile' ? 2 : 1 })
    page.on('console', (m) => m.type() === 'error' && console.log(name, m.text()))
    page.on('pageerror', (e) => console.log(name, String(e)))
    await page.goto(url)
    await page.locator('.gauge, .has-problem').first().waitFor({ timeout: 20_000 })
    // Let the score fill up first.
    await page.waitForTimeout(2500)
    await page.screenshot({ path: `${folder}/${name}.png`, fullPage: size === 'full' })
    if (name === 'mobile') return
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const open = (section) => page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: section }).click()
    await open('Compare')
    await page.getByText('Pick a UK dark sky place').click()
    for (const area of ['Northumberland', 'Yorkshire Dales']) await page.getByRole('button', { name: `Add ${area}` }).click()
    await page.locator('.compare-score').nth(2).waitFor({ timeout: 20_000 })
    await page.getByText('Pick a UK dark sky place').click()
    // Tall enough not to scroll, or the menu covers part of the picture.
    await page.setViewportSize({ width, height: 1600 })
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.locator('.compare').screenshot({ path: `${folder}/compare.png` })
    await page.setViewportSize({ width, height })
    await open('What to see')
    await page.getByRole('radio', { name: /Any time/ }).check()
    await page.getByRole('button', { name: /^Show on map: The Pleiades/ }).click()
    await page.locator('.map-view').screenshot({ path: `${folder}/map.png` })
    await page.getByRole('button', { name: 'Red night mode' }).click()
    await open('Best night')
    await page.screenshot({ path: `${folder}/red.png` })
  }),
)
await browser.close()
