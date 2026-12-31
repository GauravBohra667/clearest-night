import AxeBuilder from '@axe-core/playwright'
import { expect, test as base, type Page } from '@playwright/test'
import { openSection } from './menu'
import { NOW, mockWeather, oneClearSpell } from './weather'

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

const KIELDER = 55.23
const compare = (page: Page) => page.getByRole('region', { name: 'Compare places' })
const answer = (page: Page) => page.locator('.compare-answer')
const column = (page: Page, name: string) => compare(page).locator('.compare-columns > li').filter({ has: page.getByRole('heading', { name, exact: true }) })
async function add(page: Page, ...names: string[]) {
  await openSection(page, 'Compare')
  const list = page.getByText('Pick a UK dark sky place')
  if (!(await page.locator('.dark-places').isVisible())) await list.click()
  for (const name of names) await page.getByRole('button', { name: `Add ${name}` }).click()
}

test('a dark sky place with the same weather wins, with its assumption shown', async ({ page }) => {
  await page.goto('/')
  await openSection(page, 'Compare')
  await expect(answer(page)).toHaveText('Add up to four places to see if somewhere else is clearer or darker on Saturday night.')
  await add(page, 'Northumberland')
  await expect(answer(page)).toHaveText('Northumberland is the best choice on Saturday night. Compared with Keswick, it’s darker, with similar weather.')
  await expect(column(page, 'Northumberland')).toContainText('Best choice')
  await expect(column(page, 'Northumberland')).toContainText('20:00 to 01:00')
  await expect(column(page, 'Northumberland')).toContainText('Clear Milky Way. Our assumption.')
  await expect(column(page, 'Keswick')).toContainText('A few dozen stars. Our assumption.')
  await expect(compare(page).getByRole('link', { name: 'Open-Meteo.com' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Source for Northumberland' })).toHaveAttribute('href', /^https:\/\/www\.visitkielder\.com\//)
  await page.reload()
  await expect(column(page, 'Northumberland')).toContainText('Best choice')
  await page.getByRole('button', { name: 'Remove Northumberland' }).click()
  await expect(column(page, 'Northumberland')).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Compare places' })).toBeFocused()
})

test('says "darker, but cloudier" and doesn’t send you there', async ({ page }) => {
  await mockWeather(page, (ms, latitude) => (latitude === KIELDER ? Math.max(70, oneClearSpell(ms, latitude)) : oneClearSpell(ms, latitude)))
  await page.goto('/')
  await add(page, 'Northumberland')
  await expect(column(page, 'Northumberland')).toContainText('Darker, but cloudier')
  await expect(answer(page)).toHaveText('Keswick is the best choice on Saturday night.')
  await expect(column(page, 'Keswick')).toContainText('Best choice')
})

test('points out a better night elsewhere and switches to it', async ({ page }) => {
  // Kielder is clear on Friday night, when Keswick isn't.
  const friday = (ms: number) => ms >= Date.parse('2027-01-01T19:00Z') && ms <= Date.parse('2027-01-02T02:00Z')
  await mockWeather(page, (ms, latitude) => (latitude === KIELDER ? (friday(ms) ? 2 : 96) : oneClearSpell(ms, latitude)))
  await page.goto('/')
  await add(page, 'Northumberland')
  await expect(page.getByText(/Better still this week: Northumberland on Friday night, scoring \d+\./)).toBeVisible()
  await page.getByRole('button', { name: 'Compare that night' }).click()
  await expect(answer(page)).toHaveText('Northumberland is the best choice on Friday night. Compared with Keswick, it’s darker and clearer.')
  await expect(page.getByRole('heading', { name: /^Friday 1 January 2027/ })).toBeVisible()
  await expect(page.getByText('Better still this week')).toHaveCount(0)
})

test('changing how dark a place is updates the verdict and the target list', async ({ page }) => {
  await page.goto('/')
  await add(page, 'Northumberland')
  await page.getByLabel('How dark is Keswick?').selectOption('country')
  await expect(column(page, 'Northumberland')).toContainText('Much the same')
  await expect(answer(page)).toContainText('Keswick is the best choice')
  await openSection(page, 'What to see')
  await expect(page.getByRole('radio', { name: /Countryside/ })).toBeChecked()
  await page.getByRole('radio', { name: /City/ }).check()
  await openSection(page, 'Compare')
  await expect(page.getByLabel('How dark is Keswick?')).toHaveValue('city')
  await expect(column(page, 'Northumberland')).toContainText('Darker, with similar weather')
})

test('adds a searched place by keyboard, refuses repeats and stops at five', async ({ page }) => {
  await page.route('https://geocoding-api.open-meteo.com/**', (route) => route.fulfill({
    headers: { 'access-control-allow-origin': '*' },
    json: { results: [{ id: 1, name: 'Edinburgh', latitude: 55.95206, longitude: -3.19648, timezone: 'Europe/London', country: 'United Kingdom', admin1: 'Scotland' }] },
  }))
  await page.goto('/')
  await openSection(page, 'Compare')
  const search = page.getByRole('combobox', { name: 'Add a place to compare' })
  for (const expected of ['Edinburgh added.', 'Edinburgh is already here.']) {
    await search.fill('Edinburgh')
    await expect(page.getByRole('option', { name: /Edinburgh/ })).toBeVisible()
    await search.press('Enter')
    await expect(compare(page).getByText(expected)).toBeAttached()
  }
  await expect(column(page, 'Edinburgh')).toHaveCount(1)
  await add(page, 'Northumberland', 'Exmoor', 'Eryri')
  await expect(page.getByText('That’s five places, the most you can compare.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Add South Downs' })).toBeDisabled()
  await expect(search).toHaveCount(0)
})

test('see more swaps the main place without losing the old one', async ({ page }) => {
  await page.goto('/')
  await add(page, 'Northumberland')
  await page.getByRole('button', { name: 'See more about Northumberland' }).click()
  await expect(page.locator('.where')).toBeVisible()
  await expect(page.locator('.where')).toContainText('Northumberland')
  await openSection(page, 'Compare')
  await expect(column(page, 'Northumberland')).toContainText('Your place')
  await expect(column(page, 'Keswick')).toContainText('Less dark, with similar weather')
  await openSection(page, 'What to see')
  await expect(page.getByText('We’ve assumed countryside, as this is an official dark sky place.')).toBeVisible()
})

test('sends only rounded coordinates, once per place', async ({ page }) => {
  const asked = await mockWeather(page)
  await page.goto('/')
  await expect(page.locator('.gauge')).toBeVisible()
  expect(asked).toHaveLength(2)
  await add(page, 'Northumberland')
  await expect(column(page, 'Northumberland')).toContainText('out of 100')
  expect(asked).toHaveLength(4)
  for (const url of asked.slice(2)) {
    expect(new URL(url).searchParams.get('latitude')).toBe('55.23')
    expect(new URL(url).searchParams.get('longitude')).toBe('-2.59')
  }
})

test('one place failing doesn’t spoil the rest, and can be retried', async ({ page, problems }) => {
  await page.goto('/')
  await expect(page.locator('.gauge')).toBeVisible()
  const broken = /api\.open-meteo\.com\/.*latitude=55\.23/
  await page.route(broken, (route) => route.fulfill({ status: 503, headers: { 'access-control-allow-origin': '*' } }))
  await add(page, 'Northumberland', 'Exmoor')
  await expect(column(page, 'Northumberland')).toContainText('The forecast didn’t load.')
  await expect(answer(page)).toContainText('Exmoor is the best choice on Saturday night.')
  await page.unroute(broken)
  await page.getByRole('button', { name: 'Try again for Northumberland' }).click()
  await expect(column(page, 'Northumberland')).toContainText('20:00 to 01:00')
  expect(problems.splice(0).filter((p) => !/Failed to load resource/.test(p))).toEqual([])
})

test('nights beyond the forecast can’t be compared, and say so', async ({ page }) => {
  await page.goto('/')
  await add(page, 'Northumberland')
  await page.getByLabel('Pick a date').fill('2027-03-01')
  await expect(answer(page)).toHaveText('The forecast only covers the next seven nights. Pick one of those to compare places.')
  await expect(page.locator('.compare-columns')).toHaveCount(0)
})

test('five places fit the page and pass the accessibility checks', async ({ page }) => {
  await page.goto('/')
  await add(page, 'Northumberland', 'Exmoor', 'Tomintoul and Glenlivet', 'Bannau Brycheiniog')
  await expect(page.locator('.compare-score')).toHaveCount(5)
  await page.getByText('How we compare places').click()
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
  const { violations } = await new AxeBuilder({ page }).include('.compare').analyze()
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`)).toEqual([])
})
