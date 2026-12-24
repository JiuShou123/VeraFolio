import { defineConfig } from '@playwright/test'
import { randomUUID } from 'node:crypto'

const db = process.env.VERAFOLIO_TEST_DATABASE_URL
const authDB = process.env.VERAFOLIO_AUTH_DATABASE_URL
if (!db || !['/verafolio_test', '/verafolio_test_mobile'].includes(new URL(db).pathname) || authDB !== db + '_auth')
  throw new Error('Run uv run --locked --no-env-file scripts/check.py web <desktop|mobile> <file.spec.ts> for isolated Hub tests')

const api = process.env.VERAFOLIO_API_PORT ?? '58101'
const auth = process.env.VERAFOLIO_AUTH_PORT ?? '58103'
const token = (process.env.VERAFOLIO_TEST_AUTH_TOKEN ??= randomUUID())
const web = process.env.VERAFOLIO_WEB_PORT ?? '58102'
const baseURL = 'http://127.0.0.1:' + web
const hub = {
  origin: baseURL, localStorage: [],
  indexedDB: [{ name: 'verafolio', version: 2, stores: [
    { name: 'drafts', autoIncrement: false, indexes: [], records: [] },
    { name: 'settings', autoIncrement: false, indexes: [], records: [{ key: 'server', value: baseURL }] },
  ] }],
}

export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.spec.ts',
  testIgnore: ['**/standalone*.spec.ts', '**/production*.spec.ts'],
  workers: 1,
  use: { baseURL, storageState: { cookies: [], origins: [hub] }, channel: process.env.PLAYWRIGHT_CHANNEL, screenshot: 'only-on-failure' },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1440, height: 900 } } },
    { name: 'mobile', use: { viewport: { width: 360, height: 800 } } },
  ],
  webServer: [
    {
      command: 'uv run --locked --no-env-file python -m tests.hub --interrupt-stream',
      cwd: '..',
      env: { VERAFOLIO_DATABASE_URL: db, VERAFOLIO_API_PORT: api, VERAFOLIO_ACCESS_TOKEN: '' },
      url: 'http://127.0.0.1:' + api + '/api/spaces',
    },
    {
      command: 'uv run --locked --no-env-file python -m tests.hub',
      cwd: '..',
      env: {
        VERAFOLIO_DATABASE_URL: authDB,
        VERAFOLIO_API_PORT: auth,
        VERAFOLIO_WEB_ORIGIN: baseURL,
        VERAFOLIO_ACCESS_TOKEN: token,
      },
      url: 'http://127.0.0.1:' + auth + '/api/health',
    },
    {
      command: 'pnpm exec vite --config tests/vite.config.ts --bypass-lock',
      env: { VERAFOLIO_WEB_PORT: web, VERAFOLIO_API_PORT: api },
      url: baseURL,
    },
  ],
})
