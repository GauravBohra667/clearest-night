import { expect, test as base, type Page } from '@playwright/test'
import { openSection } from './menu'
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

const map = (page: Page) => page.getByRole('group', { name: 'Sky map' })
const reading = (page: Page) => page.locator('.map-reading')
const about = (page: Page) => page.locator('.map-about')
const eyes = (page: Page) => page.getByRole('region', { name: 'With just your eyes' })
const gear = (page: Page, name: string) => page.getByRole('radio', { name: new RegExp(`^${name}`) }).check()
const show = (page: Page, name: string) => page.getByRole('button', { name: `Show on map: ${name}` })

test('lists targets for the best hours, with when, where and how to find them', async ({ page }) => {
  await page.goto('/')
  await openSection(page, 'What to see')
  await expect(page.getByRole('radio', { name: /Best hours\s*20:00 to 01:00/ })).toBeChecked()
  const pleiades = eyes(page).getByRole('listitem').filter({ hasText: 'The Pleiades' })
  await expect(pleiades).toContainText('20:00 to 01:00')
  await expect(pleiades).toContainText(/Face south and look six fists up from the horizon \(60°\)/)
  await expect(pleiades).toContainText('the bright star Aldebaran in Taurus')
  await gear(page, 'Binoculars')
  await expect(page.getByRole('heading', { name: 'With binoculars' })).toBeVisible()
  await expect(pleiades).toHaveCount(0)
  await gear(page, 'Small telescope')
  await expect(page.getByRole('heading', { name: 'With a small telescope' })).toBeVisible()
  await expect(page.getByText('Never look at the Sun')).toBeVisible()
})

test('show on map turns the map, sets both sliders and says where to look', async ({ page }) => {
  await page.goto('/')
  await openSection(page, 'What to see')
  await show(page, 'The Pleiades (M45)').click()
  await expect(map(page)).toBeFocused()
  await expect(map(page)).toBeInViewport()
  await expect(reading(page)).toHaveText(/^The Pleiades \(M45\): 60° up in the south at 21:\d0\.$/)
  await expect(about(page)).toContainText('Facing south at 21:')
  const onMap = await page.getByRole('slider', { name: 'Map time' }).inputValue()
  await openSection(page, 'Hourly')
  await expect(page.getByRole('slider', { name: 'Time', exact: true })).toHaveValue(onMap)
})

test('tapping a planet on the map names it, until the time changes', async ({ page }) => {
  // No smooth scrolling, so the map isn't moving when it's clicked.
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await openSection(page, 'What to see')
  await page.getByRole('radio', { name: /Any time/ }).check()
  await show(page, 'Jupiter').click()
  // The chosen target is centred.
  const box = (await map(page).boundingBox())!
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  await expect(reading(page)).toHaveText(/^Jupiter: a planet\. It’s \d+° up in the south\.$/)
  await page.getByRole('slider', { name: 'Map time' }).press('ArrowRight')
  await expect(reading(page)).toHaveText(/^Jupiter: \d+° up in the south at 03:30\.$/)
})

test('the map can be used by keyboard, buttons and dragging', async ({ page }) => {
  await page.goto('/')
  await openSection(page, 'Sky map')
  await map(page).focus()
  await expect(about(page)).toContainText('Facing south')
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight')
  await expect(about(page)).toContainText('Facing south-west')
  await page.getByRole('button', { name: 'East', exact: true }).click()
  await expect(about(page)).toContainText('Facing east')
  await expect(page.getByRole('button', { name: 'East', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Whole sky' }).click()
  await expect(about(page)).toContainText('The whole sky')
  await page.getByRole('button', { name: 'South', exact: true }).click()
  await map(page).scrollIntoViewIfNeeded()
  const box = (await map(page).boundingBox())!
  await page.mouse.move(box.x + 40, box.y + 100)
  await page.mouse.down()
  await page.mouse.move(box.x + 300, box.y + 100, { steps: 5 })
  await page.mouse.up()
  // Pulling the sky to the right turns you to the left, towards the east.
  await expect(about(page)).toContainText(/Facing (south-)?east/)
})

test('a finger can still scroll the page past the map', async ({ page }) => {
  await page.goto('/')
  await openSection(page, 'Sky map')
  await expect(map(page)).toHaveCSS('touch-action', 'pan-y')
})

test('a darker sky shows more, and the choice is remembered', async ({ page }) => {
  await page.goto('/')
  await openSection(page, 'What to see')
  await expect(page.getByText('We’ve assumed a town.')).toBeVisible()
  const andromeda = (title: string) => page.getByRole('region', { name: title }).getByText('The Andromeda Galaxy (M31)')
  await gear(page, 'Binoculars')
  await expect(andromeda('With binoculars')).toBeVisible()
  await page.getByRole('radio', { name: /Countryside/ }).check()
  await gear(page, 'Just your eyes')
  await eyes(page).getByRole('button', { name: /^Show \d+ more$/ }).click()
  await expect(andromeda('With just your eyes')).toBeVisible()
  await page.reload()
  await expect(page.getByRole('radio', { name: /Countryside/ })).toBeChecked()
  await expect(page.getByText('This is your choice, not a measurement.')).toBeVisible()
})

test('gives a realistic rate on a meteor shower’s peak night', async ({ page }) => {
  await page.goto('/')
  await openSection(page, 'What to see')
  await page.getByLabel('Pick a date').fill('2027-01-03')
  await expect(page.getByRole('heading', { name: 'Quadrantids: peak night' })).toBeVisible()
  await expect(page.getByText(/^Expect about \d+ an hour at best/)).toBeVisible()
  await expect(page.getByText('You may read “80 an hour”')).toBeVisible()
  await page.getByLabel('Pick a date').fill('2027-02-14')
  await expect(page.getByText('No main showers are active on this night.')).toBeVisible()
  await expect(page.getByText(/Next big one to plan for: Lyrids, on the night of Thursday 22 April 2027/)).toBeVisible()
})

test('from the southern hemisphere it faces north and lists southern sights', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('clearest-night:place', JSON.stringify({
    name: 'Sydney', region: 'Australia', latitude: -33.87, longitude: 151.21, zone: 'Australia/Sydney',
  })))
  await page.goto('/')
  await openSection(page, 'Sky map')
  await expect(about(page)).toContainText('Facing north')
  await openSection(page, 'What to see')
  await page.getByRole('radio', { name: /Any time/ }).check()
  await expect(eyes(page)).toContainText('The Southern Cross')
  await expect(eyes(page)).not.toContainText('The Plough')
})

test('the map is also available as a list', async ({ page }) => {
  await page.goto('/')
  await openSection(page, 'Sky map')
  await page.getByText(/^What’s up at .* as a list$/).click()
  await expect(page.getByRole('row', { name: /^Aldebaran Star south-east \d+°$/ })).toBeVisible()
})

test('star data missing, then recovering', async ({ page, problems }) => {
  await page.route('**/data/stars.json', (route) => route.fulfill({ status: 500 }))
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Saturday night, 20:00 to 01:00')
  await openSection(page, 'Sky map')
  await expect(page.getByText('The star map didn’t load.')).toBeVisible()
  await page.unroute('**/data/stars.json')
  await page.locator('.see').getByRole('button', { name: 'Try again' }).click()
  await expect(map(page)).toBeVisible()
  expect(problems.splice(0).filter((p) => !/Failed to load resource/.test(p))).toEqual([])
})
