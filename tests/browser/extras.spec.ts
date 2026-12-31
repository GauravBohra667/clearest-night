import { readFile } from 'node:fs/promises'
import AxeBuilder from '@axe-core/playwright'
import { expect, test as base, type Page } from '@playwright/test'
import ICAL from 'ical.js'
import { openSection, SECTION_NAMES } from './menu'
import { NOW, mockWeather } from './weather'

const test = base.extend<{ problems: string[] }>({
  problems: [async ({ page }, use) => {
    const problems: string[] = []
    page.on('console', (m) => m.type() === 'error' && problems.push(m.text()))
    page.on('pageerror', (e) => problems.push(String(e)))
    await page.clock.setFixedTime(NOW)
    await mockWeather(page)
    await use(problems)
    expect(problems).toEqual([])
  }, { auto: true }],
})

const hero = (page: Page) => page.getByRole('region', { name: 'Best night' })
const redButton = (page: Page) => page.getByRole('button', { name: 'Red night mode' })
const dialog = (page: Page) => page.getByRole('dialog', { name: 'Share this night' })

/** The strongest green or blue, and red, in a screenshot. Read in a spare page. */
async function strongest(page: Page, png: Buffer): Promise<{ red: number; other: number }> {
  const spare = await page.context().newPage()
  try {
    return await spare.evaluate(async (data) => {
      const image = new Image()
      image.src = `data:image/png;base64,${data}`
      await image.decode()
      const canvas = document.createElement('canvas')
      canvas.width = image.width
      canvas.height = image.height
      const ctx = canvas.getContext('2d')!
      ctx.drawImage(image, 0, 0)
      const { data: p } = ctx.getImageData(0, 0, canvas.width, canvas.height)
      let red = 0
      let other = 0
      for (let i = 0; i < p.length; i += 4) {
        red = Math.max(red, p[i]!)
        other = Math.max(other, p[i + 1]!, p[i + 2]!)
      }
      return { red, other }
    }, png.toString('base64'))
  } finally {
    await spare.close()
  }
}

test('red night mode shows no green or blue anywhere, and is remembered', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.gauge')).toBeVisible()
  expect((await strongest(page, await page.screenshot())).other).toBeGreaterThan(200)
  await redButton(page).click()
  await expect(redButton(page)).toHaveAttribute('aria-pressed', 'true')
  const normal = page.viewportSize()!
  for (const section of SECTION_NAMES) {
    await openSection(page, section)
    if (section === 'Hourly') await page.getByText('Show the maths').click()
    if (section === 'Sky map') await expect(page.locator('.map-view canvas')).toBeVisible()
    // A window as tall as the page. A stitched full-page picture would miss the red filter.
    await page.setViewportSize({ ...normal, height: await page.evaluate(() => document.documentElement.scrollHeight) })
    const whole = await strongest(page, await page.screenshot({ animations: 'disabled' }))
    await page.setViewportSize(normal)
    expect(whole.other, section).toBeLessThanOrEqual(2)
    expect(whole.red, section).toBe(255)
  }
  await openSection(page, 'Best night')
  // Dialogs and tooltips are drawn above the page, so check them on their own.
  await hero(page).getByRole('button', { name: 'Share' }).click()
  await expect(dialog(page)).toBeVisible()
  expect((await strongest(page, await page.screenshot({ animations: 'disabled' }))).other).toBeLessThanOrEqual(2)
  await page.keyboard.press('Escape')
  await hero(page).getByRole('button', { name: 'High confidence' }).click()
  expect((await strongest(page, await page.screenshot({ animations: 'disabled' }))).other).toBeLessThanOrEqual(2)
  await page.reload()
  await expect(redButton(page)).toHaveAttribute('aria-pressed', 'true')
  await redButton(page).click()
  await expect(page.locator('html')).not.toHaveAttribute('data-red')
})

test('red night mode is still readable, by the accessibility rules', async ({ page }) => {
  await page.goto('/')
  await openSection(page, 'Hourly')
  await redButton(page).click()
  await page.getByText('Show the maths').click()
  for (const section of SECTION_NAMES) {
    await openSection(page, section)
    const { violations } = await new AxeBuilder({ page }).analyze()
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`), section).toEqual([])
  }
})

test('adds the best night to a calendar', async ({ page }) => {
  await page.goto('/')
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Add to calendar' }).first().click()])
  expect(file.suggestedFilename()).toBe('stargazing-keswick-2027-01-02.ics')
  const event = new ICAL.Event(new ICAL.Component(ICAL.parse(await readFile(await file.path(), 'utf8'))).getFirstSubcomponent('vevent')!)
  expect(event.summary).toBe('Stargazing: Keswick')
  expect(event.startDate.toJSDate().toISOString()).toBe('2027-01-02T20:00:00.000Z')
  expect(event.endDate.toJSDate().toISOString()).toBe('2027-01-03T01:00:00.000Z')
})

test('shares a picture and a link, and the link opens the same night', async ({ page, context }, info) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/')
  await hero(page).getByRole('button', { name: 'Share' }).click()
  await expect(dialog(page).getByRole('img', { name: /^Keswick\. Saturday night, 20:00 to 01:00, Saturday 2 January 2027\. \d+ out of 100, excellent\.$/ })).toBeVisible()
  const [file] = await Promise.all([page.waitForEvent('download'), dialog(page).getByRole('button', { name: 'Save picture' }).click()])
  expect(file.suggestedFilename()).toBe('stargazing-keswick-2027-01-02.png')
  await file.saveAs(info.outputPath('picture.png'))
  const picture = await readFile(info.outputPath('picture.png'))
  expect([picture.readUInt32BE(16), picture.readUInt32BE(20)]).toEqual([1200, 630])
  expect((await strongest(page, picture)).red).toBeGreaterThan(200)
  await dialog(page).getByRole('button', { name: 'Copy link' }).click()
  await expect(dialog(page).getByRole('status')).toHaveText('Link copied.')
  const link = await page.evaluate(() => navigator.clipboard.readText())
  expect(link).toBe(await dialog(page).getByLabel('Link').inputValue())
  const { violations } = await new AxeBuilder({ page }).include('.share').analyze()
  expect(violations.map((v) => v.id)).toEqual([])
  await dialog(page).getByRole('button', { name: 'Close' }).click()
  await expect(hero(page).getByRole('button', { name: 'Share' })).toBeFocused()

  await page.goto('about:blank')
  await page.goto(link)
  await expect(page.locator('.where')).toContainText('Keswick')
  await expect(page.getByText('From a shared link')).toBeVisible()
  await openSection(page, 'Hourly')
  await expect(page.getByRole('heading', { name: /^Saturday 2 January 2027/ })).toBeVisible()
})

test('a shared link doesn’t replace your own place until you say so', async ({ page }) => {
  const link = (night: string) => `/#at=-33.87,151.21&name=Sydney&area=Australia&zone=Australia/Sydney&night=${night}`
  await page.addInitScript(() => {
    if (location.protocol === 'http:' && !localStorage.getItem('clearest-night:place')) {
      localStorage.setItem('clearest-night:place', JSON.stringify({ name: 'Edinburgh', region: 'Scotland', latitude: 55.95, longitude: -3.2, zone: 'Europe/London' }))
    }
  })
  await page.goto('/')
  await expect(page.locator('.where')).toContainText('Edinburgh')
  // Following a link while the app is already open.
  await page.evaluate((hash) => { location.hash = hash }, link('2027-01-04').slice(1))
  await expect(page.locator('.where')).toContainText('Sydney')
  await expect(page.getByText('You were sent Monday 4 January.')).toBeVisible()
  await page.getByRole('button', { name: 'See that night' }).click()
  await expect(page.getByRole('heading', { name: /^Monday 4 January 2027/ })).toBeVisible()
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
  await page.goto('about:blank')
  await page.goto('/')
  await expect(page.locator('.where')).toContainText('Edinburgh')

  await page.goto('about:blank')
  await page.goto(link('2026-12-01'))
  await expect(page.getByText('The night in this link has passed, so here’s the coming week.')).toBeVisible()
  await page.getByRole('button', { name: 'Save as my place' }).click()
  await expect(page.getByText('From a shared link')).toHaveCount(0)
  expect(new URL(page.url()).hash).toBe('')
  await page.reload()
  await expect(page.locator('.where')).toContainText('Sydney')
})

test('a broken link just opens the app', async ({ page }) => {
  await page.goto('/#at=999,999&zone=Nowhere&name=<b>x</b>')
  await expect(page.getByText('Example place')).toBeVisible()
})

test('shows the maths for the time on the slider', async ({ page }) => {
  await page.goto('/')
  await openSection(page, 'Hourly')
  await page.getByText('Show the maths').click()
  const maths = page.locator('.maths')
  await expect(maths).toContainText('for Keswick at 20:00')
  await maths.getByRole('combobox', { name: 'Work out where to find' }).selectOption('Jupiter')
  await expect(maths).toContainText('Find Jupiter on its orbit')
  await expect(maths).toContainText(/Guesses for E: \S+° → \S+°/)
  // The panel's score is the one in the hourly table.
  await page.getByText('Hour by hour in numbers').click()
  const score = await page.getByRole('row', { name: /^20:00/ }).getByRole('cell').first().innerText()
  const sum = await maths.locator('.working-score .sum').innerText()
  expect(Math.round(Number(/= ([\d.]+)$/.exec(sum)![1]))).toBe(Number(score))
  await maths.getByRole('combobox').selectOption('Moon')
  await expect(maths).toContainText('The Moon is so close')
  await page.getByRole('slider', { name: 'Time', exact: true }).press('ArrowRight')
  await expect(maths).toContainText('for Keswick at 20:10')
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
})

test('asks again soon if the 51 runs didn’t load', async ({ page, problems }) => {
  const runs = 'https://ensemble-api.open-meteo.com/**'
  const fail = (route: import('@playwright/test').Route) => route.fulfill({ status: 503, headers: { 'access-control-allow-origin': '*' } })
  await page.route(runs, fail)
  await page.goto('/')
  await expect(page.getByText('We couldn’t compare forecast runs')).toBeVisible()
  await page.unroute(runs, fail)
  await page.clock.setFixedTime(NOW + 5 * 60_000)
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expect(page.getByText('45 of 51 forecast runs agree.')).toBeVisible()
  expect(problems.splice(0).filter((p) => !/Failed to load resource/.test(p))).toEqual([])
})

test('nothing runs off the side at any width', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.gauge')).toBeVisible()
  for (const section of SECTION_NAMES) for (const width of [320, 390, 600, 740, 768, 900, 1024, 1280]) {
    await page.setViewportSize({ width, height: 900 })
    await openSection(page, section)
    // The page hides sideways overflow because of the full-width scene, so measure what's in it.
    const outside = await page.evaluate(() =>
      [...document.querySelectorAll('#root *')]
        .filter((e) => !e.closest('.scene, .table-scroll, .map-view, .timeline') && e.getBoundingClientRect().right > innerWidth + 1)
        .map((e) => e.className || e.tagName))
    expect(outside, `${section} at ${width} pixels`).toEqual([])
  }
})

const sceneChanges = (page: Page) => page.evaluate(async () => {
  const canvas = document.querySelector<HTMLCanvasElement>('.scene canvas')!
  const before = canvas.toDataURL()
  await new Promise((done) => setTimeout(done, 1200))
  return canvas.toDataURL() !== before
})

test('the scene moves, and stops for people who ask for less motion', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.gauge')).toBeVisible()
  expect(await sceneChanges(page)).toBe(true)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.waitForTimeout(200)
  expect(await sceneChanges(page)).toBe(false)
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0)
})

test('the scene rests when it is scrolled out of sight', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.gauge')).toBeVisible()
  await page.locator('footer').scrollIntoViewIfNeeded()
  await page.waitForTimeout(300)
  expect(await sceneChanges(page)).toBe(false)
})

test('nothing but the scene keeps moving for more than a few seconds', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.gauge')).toBeVisible()
  await openSection(page, 'What to see')
  await page.getByRole('radio', { name: /^Binoculars/ }).check()
  await page.locator('#gear-binoculars svg').scrollIntoViewIfNeeded()
  await expect(page.locator('#gear-binoculars .icon-binoculars')).toBeVisible()
  const endless = await page.evaluate(() => document.getAnimations().filter((a) => a.effect!.getComputedTiming().endTime === Infinity).length)
  expect(endless).toBe(0)
})

test('the scene also rests while another section is open, and starts again after', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.gauge')).toBeVisible()
  await openSection(page, 'Hourly')
  await page.waitForTimeout(300)
  expect(await sceneChanges(page)).toBe(false)
  await openSection(page, 'Best night')
  await page.waitForTimeout(300)
  expect(await sceneChanges(page)).toBe(true)
})
