import AxeBuilder from '@axe-core/playwright'
import { expect, test as base, type Page } from '@playwright/test'
import { menuButton, openSection, SECTION_NAMES } from './menu'
import { NOW, breakWeather, mockWeather } from './weather'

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
    await page.clock.setFixedTime(NOW)
    await mockWeather(page)
    await use(problems)
    expect(problems).toEqual([])
  }, { auto: true }],
})

/** The browser itself logs failed requests. Allow only those. */
const expectOnlyFailedRequests = (problems: string[]) =>
  expect(problems.splice(0).filter((p) => !/Failed to load resource/.test(p))).toEqual([])
const mockSearch = (page: Page, results: unknown[]) =>
  page.route(GEOCODER, (route) => route.fulfill({ json: { results }, headers: { 'access-control-allow-origin': '*' } }))
const heading = (page: Page) => page.getByRole('heading', { level: 1 })
const nights = (page: Page) => page.getByRole('region', { name: /next seven nights/ }).getByRole('button')
const BEST = 'Saturday night, 20:00 to 01:00'

test('opens on an example with one clear answer in view', async ({ page }) => {
  await page.goto('/')
  await expect(heading(page)).toHaveText(BEST)
  await expect(page.getByText('Example place')).toBeVisible()
  await expect(page.getByText(/Clear skies \(\d+% cover\), fully dark, no moonlight\. Around 2°C\./).first()).toBeVisible()
  await expect(page.locator('.gauge')).toContainText('out of 100')
  await expect(page.getByText('45 of 51 forecast runs agree.')).toBeVisible()
  for (const part of [heading(page), page.locator('.gauge'), page.locator('.answer .detail')]) await expect(part).toBeInViewport()
})

test('weather data is credited next to where it is shown', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.answer').getByRole('link', { name: 'Open-Meteo.com' })).toHaveAttribute('href', 'https://open-meteo.com/')
  for (const name of ['Hourly', 'What to see', 'Sky map'] as const) {
    await openSection(page, name)
    await expect(page.locator('main').getByRole('link', { name: 'Open-Meteo.com' })).toBeVisible()
  }
})

test('ranks seven nights and opens any of them', async ({ page }) => {
  await page.goto('/')
  await expect(nights(page)).toHaveCount(7)
  await expect(nights(page).first()).toContainText('Saturday night')
  await expect(nights(page).first()).toHaveAttribute('aria-pressed', 'true')
  const scores = await page.locator('.rank-score strong').allTextContents()
  expect(scores.map(Number)).toEqual(scores.map(Number).sort((a, b) => b - a))
  await nights(page).filter({ hasText: 'Tonight' }).click()
  await expect(page.getByRole('heading', { name: /Thursday 31 December 2026/ })).toContainText('Tonight')
  await expect(heading(page)).toHaveText('Hour by hour')
  await expect(heading(page)).toBeFocused()
  await openSection(page, 'Best night')
  // The answer at the top doesn't change with the night being viewed.
  await expect(heading(page)).toHaveText(BEST)
})

test('a poor week is reported honestly', async ({ page }) => {
  await mockWeather(page, () => 90)
  await page.goto('/')
  await expect(heading(page)).toHaveText('No good nights this week')
  await expect(page.getByText('Cloud is the main problem. The least bad is')).toBeVisible()
})

test('a fully overcast week blames cloud', async ({ page }) => {
  await mockWeather(page, () => 100)
  await page.goto('/')
  await expect(heading(page)).toHaveText('No good nights this week')
  await expect(nights(page).first()).toContainText('Cloudy all night')
})

test('warns when most forecast runs disagree', async ({ page }) => {
  await mockWeather(page, (ms) => (ms < NOW + 14 * 3_600_000 ? 0 : 100), 20)
  await page.goto('/')
  await expect(heading(page)).toContainText('Tonight, now until')
  await expect(page.locator('.confidence').getByRole('button', { name: 'Low confidence' })).toBeVisible()
  await expect(page.getByText('treat this as a chance rather than a plan')).toBeVisible()
})

test('search by keyboard alone, and the place is remembered', async ({ page }) => {
  await mockSearch(page, [EDINBURGH])
  await page.goto('/')
  await expect(heading(page)).toHaveText(BEST)
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'Red night mode' })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('combobox', { name: 'Search for a place' })).toBeFocused()
  await page.keyboard.type('Edinb')
  await expect(page.getByRole('option', { name: /Edinburgh/ })).toHaveAttribute('aria-selected', 'true')
  await page.keyboard.press('Enter')
  await expect(page.locator('.where')).toContainText('Scotland, United Kingdom')
  await expect(page.getByRole('status').first()).toContainText(`Edinburgh: ${BEST}`)
  await page.reload()
  await expect(page.locator('.where')).toContainText('Edinburgh')
})

test('dates beyond the forecast show the sky only, including a June night', async ({ page }) => {
  await page.goto('/')
  await openSection(page, 'Hourly')
  await page.getByLabel('Pick a date').fill('2027-06-21')
  await expect(page.getByText('It never gets fully dark.')).toBeVisible()
  await expect(page.getByText('There’s no cloud forecast for this date')).toBeVisible()
  await expect(page.locator('.column')).toHaveCount(0)
  await page.getByLabel('Pick a date').fill('2027-03-27')
  await expect(page.getByText('The clocks go forward by an hour during this night')).toBeVisible()
})

test('the time slider works by keyboard and says what it shows', async ({ page }) => {
  await page.goto('/')
  await openSection(page, 'Hourly')
  const slider = page.getByRole('slider', { name: 'Time', exact: true })
  await expect(slider).toHaveAttribute('aria-valuetext', /^20:00: fully dark\. Moon below the horizon\. \d+% cloud\. Score \d+ out of 100\.$/)
  await slider.focus()
  await page.keyboard.press('ArrowRight')
  await expect(slider).toHaveAttribute('aria-valuetext', /^20:10/)
  await openSection(page, 'Best night')
  await nights(page).filter({ hasText: 'Tonight' }).click()
  await expect(page.getByText('That’s now.')).toBeVisible()
  await slider.focus()
  await page.keyboard.press('End')
  await page.getByRole('button', { name: 'Back to now' }).click()
  await expect(page.getByText('That’s now.')).toBeVisible()
})

test('the chart is also available as a table, opened by keyboard', async ({ page }) => {
  await page.goto('/')
  await openSection(page, 'Hourly')
  await page.getByText('Hour by hour in numbers').first().focus()
  await page.keyboard.press('Enter')
  const row = page.getByRole('row', { name: /^20:00/ })
  await expect(row).toContainText('fully dark')
  await expect(row).toContainText('6 mph')
  await openSection(page, 'Best night')
  await page.getByText('How the score works').click()
  await expect(page.getByText('These weights are our judgement, not science')).toBeVisible()
})

test('short explanations open and close by keyboard and stay on screen', async ({ page }) => {
  await page.goto('/')
  await page.locator('.confidence').getByRole('button', { name: 'High confidence' }).focus()
  await page.keyboard.press('Enter')
  const note = page.locator('.term-note:popover-open')
  await expect(note).toContainText('51 runs')
  const box = (await note.boundingBox())!
  const { width, height } = page.viewportSize()!
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(width)
  expect(box.y).toBeGreaterThanOrEqual(0)
  expect(box.y + box.height).toBeLessThanOrEqual(height)
  await page.keyboard.press('Escape')
  await expect(note).toHaveCount(0)
})

test.describe('my location', () => {
  test.use({ geolocation: { latitude: 51.507351, longitude: -0.127758 }, permissions: ['geolocation'] })
  test('only rounded coordinates leave the device', async ({ page }) => {
    const outside: string[] = []
    page.on('request', (r) => !r.url().startsWith('http://localhost') && outside.push(r.url()))
    await page.goto('/')
    await expect(heading(page)).toHaveText(BEST)
    outside.length = 0
    await page.getByRole('button', { name: 'Use my location' }).click()
    await expect(page.locator('.where')).toContainText('51.51, -0.13')
    await expect(page.locator('.gauge')).toBeVisible()
    expect(outside).toHaveLength(2)
    for (const address of outside) expect(address).toContain('latitude=51.51&longitude=-0.13&')
    expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('51.507')
  })
})

test.describe('my location, to compare', () => {
  test.use({ geolocation: { latitude: 51.507351, longitude: -0.127758 }, permissions: ['geolocation'] })
  test('can be added beside the main place', async ({ page }) => {
    await page.goto('/')
    await openSection(page, 'Compare')
    await page.getByRole('button', { name: 'Add my location' }).click()
    await expect(page.locator('.compare-columns > li')).toHaveCount(2)
    await expect(page.locator('.compare-columns > li').last()).toContainText('My location')
  })
})

test('location refused', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Use my location' }).click()
  await expect(page.getByRole('alert')).toContainText('Search for a place instead')
})

const mockPostcodes = (page: Page, asked: string[] = []) =>
  page.route('https://api.postcodes.io/**', (route) => {
    const { pathname } = new URL(route.request().url())
    asked.push(pathname)
    const result = pathname === '/postcodes/EH11YZ' || pathname === '/outcodes/EH1'
      ? { latitude: 55.950123, longitude: -3.190456, parish: null, admin_district: 'City of Edinburgh', country: 'Scotland' }
      : null
    return route.fulfill({ status: result ? 200 : 404, json: { result }, headers: { 'access-control-allow-origin': '*' } })
  })

test('search by UK postcode, which is never saved whole', async ({ page }) => {
  const asked: string[] = []
  await mockPostcodes(page, asked)
  await mockSearch(page, [])
  await page.goto('/')
  await expect(heading(page)).toHaveText(BEST)
  await page.getByRole('combobox', { name: 'Search for a place' }).fill('eh1 1yz')
  await page.getByRole('option', { name: 'EH1 1YZ City of Edinburgh, Scotland' }).click()
  await expect(page.locator('.where')).toContainText('EH1 City of Edinburgh, Scotland')
  await expect(heading(page)).toHaveText(BEST)
  expect(asked).toEqual(['/postcodes/EH11YZ'])
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toMatch(/1yz|55\.9501/i)
})

test('a postcode that doesn’t exist', async ({ page, problems }) => {
  await mockPostcodes(page)
  await page.goto('/')
  await page.getByRole('combobox', { name: 'Search for a place' }).fill('ZZ99 9ZZ')
  await expect(page.getByText('That postcode couldn’t be found')).toBeVisible()
  expectOnlyFailedRequests(problems)
})

test('the hourly chart has a key for everything it shows', async ({ page }) => {
  await page.goto('/')
  await expect(heading(page)).toHaveText(BEST)
  await openSection(page, 'Hourly')
  const key = page.getByRole('region', { name: 'Key' })
  await expect(key.getByRole('term')).toHaveText(['Score', 'Cloud', 'Darkness', 'Moon'])
  await expect(key.getByRole('listitem')).toHaveText([
    'Best hours', 'Other hours', 'Mostly clear', 'Some cloud', 'Mostly cloudy',
    'Daylight', 'Twilight', 'Fully dark, best for stars', 'Moon is up. A bright Moon hides faint stars',
  ])
  await expect(page.locator('.plot .row-name')).toHaveText(['Score', 'Cloud', 'Darkness', 'Moon', ''])
  // One picture for each hour with a bar.
  expect(await page.locator('.plot .cloud-icon').count()).toBe(await page.locator('.plot .column').count())
  // The band behind the chart is exactly as wide as the green bars.
  const edges = await page.evaluate(() => {
    const band = document.querySelector('.best-hours')!.getBoundingClientRect()
    const bars = [...document.querySelectorAll('.column.is-best')].map((bar) => bar.getBoundingClientRect())
    return Math.max(Math.abs(band.left - bars[0]!.left), Math.abs(band.right - bars.at(-1)!.right))
  })
  expect(edges).toBeLessThan(1)
})

test('without a forecast the key leaves out scores and cloud', async ({ page, problems }) => {
  await breakWeather(page)
  await page.goto('/')
  await expect(heading(page)).toHaveText('No cloud forecast')
  await openSection(page, 'Hourly')
  await expect(page.getByRole('region', { name: 'Key' }).getByRole('term')).toHaveText(['Darkness', 'Moon'])
  expectOnlyFailedRequests(problems)
})

test('search with no matches', async ({ page }) => {
  await mockSearch(page, [])
  await page.goto('/')
  await page.getByRole('combobox', { name: 'Search for a place' }).fill('Zzzzz')
  await expect(page.getByText('No places called “Zzzzz”')).toBeVisible()
})

test('search service down, then recovering', async ({ page, problems }) => {
  await page.route(GEOCODER, (route) => route.fulfill({ status: 500, headers: { 'access-control-allow-origin': '*' } }))
  await page.goto('/')
  await page.getByRole('combobox', { name: 'Search for a place' }).fill('Edinburgh')
  await expect(page.getByText('Search isn’t responding')).toBeVisible()
  await mockSearch(page, [EDINBURGH])
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByRole('option')).toHaveCount(1)
  expectOnlyFailedRequests(problems)
})

test('weather service down: the sky still works, and it can recover', async ({ page, problems }) => {
  await breakWeather(page)
  await page.goto('/')
  await expect(heading(page)).toHaveText('No cloud forecast')
  await openSection(page, 'Hourly')
  await expect(page.getByText('Fully dark from 18:11 to 06:20')).toBeVisible()
  await openSection(page, 'Best night')
  await mockWeather(page)
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(heading(page)).toHaveText(BEST)
  expectOnlyFailedRequests(problems)
})

test('still answers when the forecast comparison hangs', async ({ page }) => {
  await page.route('https://ensemble-api.open-meteo.com/**', () => {})
  await page.goto('/')
  await expect(heading(page)).toHaveText(BEST, { timeout: 12_000 })
  await expect(page.getByText('We couldn’t compare forecast runs')).toBeVisible()
})

test('weather service busy', async ({ page, problems }) => {
  await breakWeather(page, 429)
  await page.goto('/')
  await expect(page.getByText('The weather service is busy')).toBeVisible()
  expectOnlyFailedRequests(problems)
})

test('offline after one visit: last forecast shown with its age', async ({ page, context, problems }) => {
  await page.goto('/')
  await expect(heading(page)).toHaveText(BEST)
  await page.evaluate(() => navigator.serviceWorker.ready)
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true)
  await page.unrouteAll()
  await context.setOffline(true)
  await page.clock.setFixedTime(NOW + 5 * 3_600_000)
  await page.reload()
  await expect(heading(page)).toHaveText(BEST)
  await expect(page.getByText('You’re offline.')).toBeVisible()
  await expect(page.getByText('Showing the last forecast. Last updated 5 hours ago.')).toBeVisible()
  await openSection(page, 'What to see')
  await expect(page.getByRole('button', { name: 'Show on map: The Pleiades (M45)' })).toBeVisible()
  await page.getByRole('combobox', { name: 'Search for a place' }).fill('Edinburgh')
  await expect(page.getByText('so search isn’t available')).toBeVisible()
  problems.splice(0)
})

test('a recent forecast is reused rather than fetched again', async ({ page }) => {
  await page.goto('/')
  await expect(heading(page)).toHaveText(BEST)
  const asked = await mockWeather(page)
  await page.clock.setFixedTime(NOW + 20 * 60_000)
  await page.reload()
  await expect(page.getByText('Last updated 20 minutes ago.')).toBeVisible()
  expect(asked).toEqual([])
  await page.clock.setFixedTime(NOW + 90 * 60_000)
  await page.reload()
  await expect(page.getByText('Last updated just now.')).toBeVisible()
  expect(asked).toHaveLength(2)
})

for (const [name, cloud] of [['a good week', undefined], ['a poor week', () => 90]] as const) {
  test(`accessibility rules and page width, ${name}`, async ({ page }) => {
    await mockWeather(page, cloud)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/')
    await expect(page.locator('.gauge')).toBeVisible()
    await page.getByText('Your privacy').click()
    await page.getByText('Credits and licences').click()
    const inside = {
      'Best night': () => page.getByText('How the score works').click(),
      Hourly: () => page.getByText('Hour by hour in numbers').first().click(),
      'What to see': () => page.getByRole('button', { name: /^Show \d+ more$/ }).click(),
      'Sky map': () => page.getByText(/^What’s up at .* as a list$/).click(),
      Compare: () => page.getByText('Pick a UK dark sky place').click(),
    }
    for (const section of SECTION_NAMES) {
      await openSection(page, section)
      await inside[section]()
      // From the top, or a row half under the menu mid-scroll is measured as too small to tap.
      await page.evaluate(() => scrollTo(0, 0))
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()
      expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' ')}`), section).toEqual([])
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), section).toBeLessThanOrEqual(0)
    }
    expect(await page.locator('.cursor').evaluate((e) => getComputedStyle(e).transitionDuration)).toBe('0s')
  })
}

test('the menu opens one section at a time, and Back and reload keep your place', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.gauge')).toBeVisible()
  await expect(menuButton(page, 'Best night')).toHaveAttribute('aria-current', 'page')
  for (const [name, title] of [['Hourly', 'Hour by hour'], ['What to see', 'What to see'], ['Sky map', 'Sky map'], ['Compare', 'Compare places']] as const) {
    await openSection(page, name)
    await expect(heading(page)).toHaveText(title)
    await expect(page.locator('.menu [aria-current]')).toHaveText(name)
    await expect(page.locator('.gauge')).toBeHidden()
    expect(await page.evaluate(() => scrollY)).toBe(0)
    // The menu stays in reach at the end of the section too.
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight))
    await expect(menuButton(page, 'Best night')).toBeInViewport({ ratio: 0.95 })
  }
  await page.goBack()
  await expect(heading(page)).toHaveText('Sky map')
  await page.reload()
  await expect(heading(page)).toHaveText('Sky map')
  expect(new URL(page.url()).hash).toBe('')
  await openSection(page, 'Best night')
  await expect(heading(page)).toHaveText(BEST)
})

test('no section is a long scroll', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.gauge')).toBeVisible()
  for (const name of SECTION_NAMES) {
    await openSection(page, name)
    const screens = await page.evaluate(() => document.documentElement.scrollHeight / innerHeight)
    expect(screens, name).toBeLessThan(4.5)
  }
})

test('choices survive moving between sections, and the menu works by keyboard', async ({ page }) => {
  await page.goto('/')
  await menuButton(page, 'Hourly').focus()
  await page.keyboard.press('Enter')
  await page.getByRole('slider', { name: 'Time', exact: true }).press('ArrowRight')
  await menuButton(page, 'Hourly').focus()
  await page.keyboard.press('Tab')
  await expect(menuButton(page, 'What to see')).toBeFocused()
  await page.keyboard.press('Enter')
  await page.getByRole('radio', { name: /^Binoculars/ }).check()
  await openSection(page, 'Sky map')
  await expect(page.locator('.map-about')).toContainText('20:10')
  await page.getByRole('button', { name: 'See the list' }).click()
  await expect(page.getByRole('heading', { name: 'With binoculars' })).toBeVisible()
  await page.getByRole('button', { name: 'Later' }).click()
  await openSection(page, 'Hourly')
  await expect(page.getByRole('heading', { level: 2 })).toContainText('Sunday 3 January 2027')
})

test('tabbing never leaves the focus hidden behind the menu', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await expect(page.locator('.gauge')).toBeVisible()
  for (const name of SECTION_NAMES) {
    await openSection(page, name)
    const hidden: string[] = []
    for (const key of ['Tab', 'Shift+Tab']) {
      for (let i = 0; i < 30; i++) {
        await page.keyboard.press(key)
        const covered = await page.evaluate(() => {
          const focused = document.activeElement!
          const menu = document.querySelector('.menu')!
          if (focused === document.body || menu.contains(focused) || focused.closest('header')) return null
          const [a, b] = [focused.getBoundingClientRect(), menu.getBoundingClientRect()]
          return a.top >= b.top && a.bottom <= b.bottom ? focused.outerHTML.slice(0, 80) : null
        })
        if (covered) hidden.push(covered)
      }
    }
    expect(hidden, name).toEqual([])
  }
})

test('no search result is covered by the menu, and a click chooses it', async ({ page }) => {
  await mockSearch(page, Array.from({ length: 7 }, (_, i) => ({ ...EDINBURGH, id: i + 1, admin1: `Area ${i + 1}`, population: 100 - i })))
  const options = page.getByRole('option', { name: /Edinburgh/ })
  await page.goto('/')
  await expect(page.locator('.gauge')).toBeVisible()
  for (const [name, section] of [['Add a place to compare', 'Compare'], ['Search for a place', 'Best night']] as const) {
    await openSection(page, section)
    await page.getByRole('combobox', { name }).fill('Edinburgh')
    await expect(options).toHaveCount(7)
    const covered = await options.evaluateAll((all) => all.filter((option) => {
      option.scrollIntoView({ block: 'nearest' })
      const { left, top, width, height } = option.getBoundingClientRect()
      return !option.contains(document.elementFromPoint(left + width / 2, top + height / 2))
    }).map((option) => option.textContent))
    expect(covered, name).toEqual([])
    if (section === 'Compare') await page.keyboard.press('Escape')
  }
  await options.first().click()
  await expect(page.locator('.where')).toContainText('Area 1')
})
