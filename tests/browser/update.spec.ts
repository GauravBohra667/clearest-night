/** Publishes a second version and checks a returning visitor gets it. */
import { execFileSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { extname, join } from 'node:path'
import { expect, test } from '@playwright/test'
import { mockWeather } from './weather'

const TYPES: Record<string, string> = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json',
}

test('a returning visitor gets the new version without doing anything', async ({ page }, info) => {
  const next = info.outputPath('next-version')
  execFileSync('node', ['node_modules/vite/bin/vite.js', 'build', '--outDir', next, '--logLevel', 'error'], {
    env: { ...process.env, SITE_URL: 'https://second-version.example' },
  })
  let folder = 'dist'
  const server = createServer(async (request, response) => {
    const path = new URL(request.url!, 'http://x').pathname
    const file = path === '/' ? '/index.html' : path
    try {
      const body = await readFile(join(folder, file))
      response.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'text/plain', 'cache-control': 'no-cache' }).end(body)
    } catch {
      response.writeHead(404).end()
    }
  })
  await new Promise<void>((done) => server.listen(0, done))
  const { port } = server.address() as { port: number }
  await mockWeather(page)
  const canonical = page.locator('link[rel=canonical]')
  try {
    await page.goto(`http://localhost:${port}/`)
    await page.evaluate(() => navigator.serviceWorker.ready)
    await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true)
    await expect(canonical).toHaveAttribute('href', 'https://clearest-night.pages.dev/')

    folder = next
    await page.goto(`http://localhost:${port}/`)
    await expect(canonical).toHaveAttribute('href', 'https://second-version.example/', { timeout: 15_000 })
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  } finally {
    server.closeAllConnections()
    server.close()
  }
})
