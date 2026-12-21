import { defineConfig } from '@playwright/test'

const db = process.env.OPENMIND_TEST_DATABASE_URL
if (!db || !['/openmind_test', '/openmind_test_mobile'].includes(new URL(db).pathname))
  throw new Error('Run uv run scripts/check.py to start an isolated test database')

const api = process.env.OPENMIND_API_PORT ?? '58101'
const web = process.env.OPENMIND_WEB_PORT ?? '58102'
const baseURL = 'http://127.0.0.1:' + web

export default defineConfig({
  testDir: 'tests',
  workers: 1,
  use: { baseURL, channel: process.env.PLAYWRIGHT_CHANNEL, screenshot: 'only-on-failure' },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1440, height: 900 } } },
    { name: 'mobile', use: { viewport: { width: 360, height: 800 } } },
  ],
  webServer: [
    {
      command: 'uv run --locked python -m openmind',
      cwd: '..',
      env: { OPENMIND_DATABASE_URL: db, OPENMIND_API_PORT: api },
      url: 'http://127.0.0.1:' + api + '/api/spaces',
    },
    {
      command: 'pnpm exec vite preview',
      env: { OPENMIND_WEB_PORT: web, OPENMIND_API_PORT: api },
      url: baseURL,
    },
  ],
})
