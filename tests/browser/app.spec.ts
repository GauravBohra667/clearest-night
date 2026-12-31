import AxeBuilder from '@axe-core/playwright'
import { expect, test as base, type Page } from '@playwright/test'

const GEOCODER = 'https://geocoding-api.open-meteo.com/**'
const EDINBURGH = {
  id: 2650225, name: 'Edinburgh', latitude: 55.95206, longitude: -3.19648, timezone: 'Europe/London',
  country_code: 'GB', country: 'United Kingdom', admin1: 'Scotland',
}

/** Every test fails if the page logs an error, including blocked requests. */
const test = base.extend<{ problems: string[] }>({
  problems: [async ({ page }, use) => {
    const problems: string[] = []
    page.on('console', (m) => m.type() === 'error' && problems.push(m.text()))
    page.on('pageerror', (e) => problems.push(String(e)))
    await page.clock.setFixedTime('2026-12-31T18:00:00Z')
    await use(problems)
    expect(problems).toEqual([])
  }, { auto: true }],
})

const mockSearch = (page: Page, results: unknown[]) =>
  page.route(GEOCODER, (route) => route.fulfill({ json: { results }, headers: { 'access-control-allow-origin': '*' } }))
const heading = (page: Page) => page.getByRole('heading', { level: 1 })

test('opens on a working example without asking for anything', async ({ page }) => {
  await page.goto('/')
  await expect(heading(page)).toHaveText('Fully dark from 18:11 to 06:20')
  await expect(page.getByText('Example place')).toBeVisible()
  await expect(page.getByText('Clouds aren’t included yet')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Jupiter' })).toBeVisible()
  await expect(heading(page)).toBeInViewport()
})

test('search by keyboard alone, and the place is remembered', async ({ page }) => {
  await mockSearch(page, [EDINBURGH])
  await page.goto('/')
  await expect(heading(page)).toBeVisible()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('combobox')).toBeFocused()
  await page.keyboard.type('Edinb')
  await expect(page.getByRole('option', { name: /Edinburgh/ })).toHaveAttribute('aria-selected', 'true')
  await page.keyboard.press('Enter')
  await expect(page.locator('.where')).toContainText('Scotland, United Kingdom')
  await expect(page.getByText('Example place')).toHaveCount(0)
  await page.reload()
  await expect(page.locator('.where')).toContainText('Edinburgh')
})

test('a June night in Edinburgh is reported honestly', async ({ page }) => {
  await mockSearch(page, [EDINBURGH])
  await page.goto('/')
  await page.getByRole('combobox').fill('Edinburgh')
  await page.getByRole('option').first().click()
  await page.getByLabel('Pick a date').fill('2027-06-21')
  await expect(heading(page)).toHaveText('It never gets fully dark')
  await page.getByRole('button', { name: 'Back to tonight' }).click()
  await expect(heading(page)).toContainText('Fully dark')
})

test('moving between nights, including one when the clocks change', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: /Later/ }).click()
  await expect(page.getByText('Friday 1 January 2027')).toBeVisible()
  await page.getByLabel('Pick a date').fill('2027-03-27')
  await expect(page.getByText('The clocks go forward by an hour during this night')).toBeVisible()
})

test('the time slider works by keyboard and says what it shows', async ({ page }) => {
  await page.goto('/')
  const slider = page.getByRole('slider', { name: 'Time' })
  await expect(slider).toHaveAttribute('aria-valuetext', '18:00: almost fully dark. Moon below the horizon.')
  await slider.focus()
  await page.keyboard.press('End')
  await expect(slider).toHaveAttribute('aria-valuetext', /daylight\. Moon \d+° up/)
  await page.getByRole('button', { name: 'Back to now' }).click()
  await expect(page.getByText('That’s now.')).toBeVisible()
})

test('short explanations open and close by keyboard and stay on screen', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Fully dark' }).focus()
  await page.keyboard.press('Enter')
  const note = page.locator('.term-note:popover-open')
  await expect(note).toContainText('18° below the horizon')
  const box = (await note.boundingBox())!
  const { width, height } = page.viewportSize()!
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(width)
  expect(box.y + box.height).toBeLessThanOrEqual(height)
  await page.keyboard.press('Escape')
  await expect(note).toHaveCount(0)
})

test.describe('my location', () => {
  test.use({ geolocation: { latitude: 51.507351, longitude: -0.127758 }, permissions: ['geolocation'] })
  test('is rounded, and nothing is sent', async ({ page }) => {
    const outside: string[] = []
    page.on('request', (r) => !r.url().startsWith('http://localhost') && outside.push(r.url()))
    await page.goto('/')
    await page.getByRole('button', { name: 'Use my location' }).click()
    await expect(page.locator('.where')).toContainText('51.51, -0.13')
    expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('51.507')
    expect(outside).toEqual([])
  })
})

test('location refused', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Use my location' }).click()
  await expect(page.getByRole('alert')).toContainText('Search for a place instead')
})

test('search with no matches', async ({ page }) => {
  await mockSearch(page, [])
  await page.goto('/')
  await page.getByRole('combobox').fill('Zzzzz')
  await expect(page.getByText('No places called “Zzzzz”')).toBeVisible()
})

test('search service down, then recovering', async ({ page, problems }) => {
  await page.route(GEOCODER, (route) => route.fulfill({ status: 500, headers: { 'access-control-allow-origin': '*' } }))
  await page.goto('/')
  await page.getByRole('combobox').fill('Edinburgh')
  await expect(page.getByText('Search isn’t responding')).toBeVisible()
  await expect(heading(page)).toContainText('Fully dark')
  await page.unroute(GEOCODER)
  await mockSearch(page, [EDINBURGH])
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByRole('option')).toHaveCount(1)
  // The browser itself logs the failed request; that one is expected.
  expect(problems.splice(0).every((p) => p.includes('500'))).toBe(true)
})

test('works offline after one visit', async ({ page, context, problems }) => {
  await page.goto('/')
  await page.evaluate(() => navigator.serviceWorker.ready)
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true)
  await context.setOffline(true)
  await page.reload()
  await expect(heading(page)).toContainText('Fully dark')
  await page.getByRole('combobox').fill('Edinburgh')
  await expect(page.getByText('You’re offline')).toBeVisible()
  problems.splice(0)
})

for (const date of ['2026-12-31', '2027-06-21']) {
  test(`accessibility rules and page width, ${date}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/')
    await page.getByLabel('Pick a date').fill(date)
    const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' ')}`)).toEqual([])
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
    expect(await page.locator('.cursor').evaluate((e) => getComputedStyle(e).transitionDuration)).toBe('0s')
  })
}
