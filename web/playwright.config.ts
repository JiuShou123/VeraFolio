import { defineConfig } from '@playwright/test'
import { randomUUID } from 'node:crypto'

const db = process.env.OPENMIND_TEST_DATABASE_URL
const authDB = process.env.OPENMIND_AUTH_DATABASE_URL
if (!db || !['/openmind_test', '/openmind_test_mobile'].includes(new URL(db).pathname) || authDB !== db + '_auth')
  throw new Error('Run uv run scripts/check.py to start an isolated test database')

const api = process.env.OPENMIND_API_PORT ?? '58101'
const auth = process.env.OPENMIND_AUTH_PORT ?? '58103'
const token = (process.env.OPENMIND_TEST_AUTH_TOKEN ??= randomUUID())
const web = process.env.OPENMIND_WEB_PORT ?? '58102'
const baseURL = 'http://127.0.0.1:' + web
const hub = {
  origin: baseURL, localStorage: [],
  indexedDB: [{ name: 'openmind', version: 2, stores: [
    { name: 'drafts', autoIncrement: false, indexes: [], records: [] },
    { name: 'settings', autoIncrement: false, indexes: [], records: [{ key: 'server', value: baseURL }] },
  ] }],
}

export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.spec.ts',
  testIgnore: '**/standalone*.spec.ts',
  workers: 1,
  use: { baseURL, storageState: { cookies: [], origins: [hub] }, channel: process.env.PLAYWRIGHT_CHANNEL, screenshot: 'only-on-failure' },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1440, height: 900 } } },
    { name: 'mobile', use: { viewport: { width: 360, height: 800 } } },
  ],
  webServer: [
    {
      command: 'uv run --locked python -m openmind',
      cwd: '..',
      env: { OPENMIND_DATABASE_URL: db, OPENMIND_API_PORT: api, ACCESS_TOKEN: '' },
      url: 'http://127.0.0.1:' + api + '/api/spaces',
    },
    {
      command: 'uv run --locked python -m openmind',
      cwd: '..',
      env: {
        OPENMIND_DATABASE_URL: authDB,
        OPENMIND_API_PORT: auth,
        OPENMIND_WEB_ORIGIN: baseURL,
        OPENMIND_FAKE_LLM: '1',
        ACCESS_TOKEN: token,
      },
      url: 'http://127.0.0.1:' + auth + '/api/health',
    },
    {
      command: 'pnpm exec vite preview',
      env: { OPENMIND_WEB_PORT: web, OPENMIND_API_PORT: api },
      url: baseURL,
    },
  ],
})
