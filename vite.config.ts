import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

const SITE_URL = process.env.SITE_URL ?? 'https://clearest-night.pages.dev'

/** Use the live site's security headers in `npm run preview`, so tests cover them. */
function siteWideHeaders(): Record<string, string> {
  const block = readFileSync('public/_headers', 'utf8').split(/\r?\n\r?\n/)[0]!
  return Object.fromEntries(
    block.split(/\r?\n/).slice(1).map((line) => {
      const colon = line.indexOf(':')
      return [line.slice(0, colon).trim(), line.slice(colon + 1).trim()]
    }),
  )
}

export default defineConfig({
  // Embedded fonts would be blocked by the security policy, so keep them as files.
  build: { assetsInlineLimit: 0 },
  preview: { headers: siteWideHeaders() },
  plugins: [
    react(),
    { name: 'site-url', transformIndexHtml: (html) => html.replaceAll('%SITE_URL%', SITE_URL) },
    VitePWA({
      registerType: 'prompt',
      injectRegister: null,
      includeAssets: ['favicon.svg', 'stars.svg', 'favicon-32.png', 'apple-touch-icon.png'],
      workbox: {
        globPatterns: ['**/*.{js,css,html,woff2}', 'data/*.json'],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
      },
      manifest: {
        id: '/',
        name: 'Clearest Night',
        short_name: 'Clearest Night',
        description: 'The best night and hours to go stargazing this week.',
        lang: 'en-GB',
        start_url: '/',
        display: 'standalone',
        background_color: '#060b0a',
        theme_color: '#060b0a',
        categories: ['weather', 'education', 'travel'],
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
})
