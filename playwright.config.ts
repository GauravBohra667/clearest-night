import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'tests/browser',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // More than this starves a laptop with other programs open and causes false failures.
  workers: 2,
  // Windows can hold up every program's connections for about 10 seconds. A second try shows such a test
  // as "flaky", not failed. GitHub gets no second try, so a real fault still fails there.
  retries: process.env.CI ? 0 : 1,
  reporter: 'list',
  use: { baseURL: 'http://localhost:4174', locale: 'en-GB', timezoneId: 'Europe/London', trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1440, height: 900 } } },
    { name: 'mobile', use: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } },
  ],
  webServer: { command: 'npm run preview -- --port 4174 --strictPort', port: 4174, reuseExistingServer: false },
})
