import { defineConfig } from '@playwright/test'

const port = process.env.VERAFOLIO_WEB_PORT ?? '58221'
const baseURL = 'http://127.0.0.1:' + port

export default defineConfig({
  testDir: 'tests',
  testMatch: '**/standalone*.spec.ts',
  workers: 1,
  use: { baseURL, channel: process.env.PLAYWRIGHT_CHANNEL, screenshot: 'only-on-failure' },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1440, height: 900 } } },
    { name: 'mobile', use: { viewport: { width: 360, height: 800 } } },
  ],
  webServer: {
    command: 'pnpm exec vite --config tests/vite.config.ts --bypass-lock --port ' + port,
    url: baseURL,
  },
})
