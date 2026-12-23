import { expect, test } from '@playwright/test'

test('LocalVault reopens a prior installation without forking device history or overwriting a different vault', async ({ page }) => {
  await page.goto('/')
  const path = '/src/localVault.ts'
  const before = await page.evaluate(async path => {
    const { localRequest } = await import(path)
    const { id } = await localRequest('', 'POST', { subject: 'Orbit', chapter: 'Earth' })
    await localRequest('/'+id+'/documents/stream', 'POST', {
      file: new File(['Moonlight'], 'Moon.md'), stage: async () => {},
    })
    return localRequest('/sync','GET')
  }, path)
  await page.goto('/appearance.js')
  // Simulate an older installation and a different file at the new destination.
  await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory()
    const fresh = await root.getFileHandle('verafolio.db')
    const legacy = await root.getFileHandle('openmind.db', { create: true })
    const writer = await legacy.createWritable()
    await writer.write(await fresh.getFile())
    await writer.close()
    const other = await fresh.createWritable()
    await other.write('Other vault')
    await other.close()
  })
  await page.goto('/')
  await expect(page.getByRole('alert')).toContainText('无法打开本机资料库')
  const other = await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory()
    const file = await root.getFileHandle('verafolio.db')
    const text = await (await file.getFile()).text()
    await root.removeEntry('verafolio.db')
    return text
  })
  expect(other).toBe('Other vault')
  await page.reload()
  await expect(page.getByRole('option', { name: 'Orbit · Earth' })).toHaveCount(1)
  const snapshot = () => page.evaluate(async path => (await import(path)).localRequest('/sync','GET'), path)
  expect(await snapshot()).toEqual(before)
  await page.evaluate(async path => (await import(path)).localRequest('', 'POST', {subject:'Ocean',chapter:'Tides'}), path)
  await page.reload()
  const after = await snapshot()
  expect(after.events.length).toBeGreaterThan(before.events.length)
  expect(after.events.at(-1).device_id).toBe(before.events[0].device_id)
})

test('preferences from a previous profile survive a restart alongside newer changes', async ({page}, info) => {
  await page.goto('/appearance.js')
  await page.evaluate(() => {
    localStorage.setItem('openmind.theme','dark')
    localStorage.setItem('openmind:ui-language','en-US')
    localStorage.setItem('openmind:name','Learner')
    localStorage.setItem('verafolio:name','Orbit')
    localStorage.setItem('openmind:goal','Physics')
    localStorage.setItem('openmind:sync-state','pending')
  })
  await page.goto('/')
  await expect(page.locator('html')).toHaveAttribute('data-theme','dark')
  const profile = page.getByRole('button',{name:'Settings',exact:true}).first()
  await profile.click()
  await expect(page.getByLabel('Display name')).toHaveValue('Orbit')
  await expect(page.getByLabel('Study goal')).toHaveValue('Physics')
  await page.getByLabel('Study goal').fill('Astronomy')
  await page.reload()
  await profile.click()
  await expect(page.getByLabel('Study goal')).toHaveValue('Astronomy')
  await page.screenshot({path:info.outputPath('restored-profile.png')})
})

test('connection credentials stay scoped to their original profile and server', async ({page}) => {
  await page.goto('/appearance.js')
  const server = 'https://hub.invalid'
  await page.evaluate(async server => {
    sessionStorage.setItem('openmind:' + server, 'test-token')
    await new Promise<void>((resolve,reject) => {
      const request = indexedDB.open('openmind', 2)
      request.onupgradeneeded = () => {
        request.result.createObjectStore('drafts')
        request.result.createObjectStore('settings').put(server, 'server')
      }
      request.onerror = () => reject(request.error)
      request.onsuccess = () => { request.result.close(); resolve() }
    })
  }, server)
  await page.route(server + '/api/**', route => route.fulfill({status:401,headers:{'Access-Control-Allow-Origin':'*'}}))
  const request = page.waitForRequest(server + '/api/spaces', {timeout:5000})
  await page.goto('/')
  expect((await request).headers().authorization).toBe('Bearer test-token')
  await page.goto('/appearance.js')
  await page.evaluate(async () => {
    await new Promise<void>((resolve,reject) => {
      const request = indexedDB.open('verafolio', 2)
      request.onupgradeneeded = () => {
        request.result.createObjectStore('drafts')
        request.result.createObjectStore('settings')
      }
      request.onerror = () => reject(request.error)
      request.onsuccess = () => { request.result.close(); resolve() }
    })
  })
  await page.goto('/')
  await expect(page.getByRole('alert')).toContainText('无法读取本机连接设置')
})

test('an older browser without a database list can reopen a prior IndexedDB vault', async ({page}) => {
  await page.addInitScript(() => Reflect.deleteProperty(IDBFactory.prototype, 'databases'))
  await page.goto('/appearance.js')
  await page.evaluate(() => new Promise<void>((resolve, reject) => {
    const request = indexedDB.open('openmind.db', 1)
    request.onsuccess = () => { request.result.close(); resolve() }
    request.onerror = () => reject(request.error)
  }))
  await page.goto('/')
  await expect(page.getByRole('banner')).toContainText('408')
  await page.evaluate(async path => (await import(path)).localRequest('', 'POST', {subject:'Ocean',chapter:'Tides'}), '/src/localVault.ts')
  await page.reload()
  await expect(page.getByRole('option', {name:'Ocean · Tides'})).toHaveCount(1)
})
