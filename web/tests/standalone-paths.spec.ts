import { expect, test } from '@playwright/test'
import { unzipSync } from 'fflate'
import type { Citation, SourceDocument, Space, Workbench } from '../src/api'
import type { Archive } from '../src/syncVault'
import { openStudyActions, openPane, openRightTab } from './nav'

test('LocalVault strips upload directories before indexing, citations and sync, preserving authored text', async ({ page }) => {
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const module = '/src/localVault.ts'
    const { localRequest: run } = await import(module) as typeof import('../src/localVault')
    const { id } = await run<Space>('', 'POST', { subject: '地理', chapter: '海洋' })
    const root = '/' + id + '/documents'
    const folder = crypto.randomUUID()
    const name = ['Z:', folder, '潮汐.md'].join('\\')
    const paths = [name, ['', 'home', folder, '海流.md'].join('/'), ['', '', folder, '观测.md'].join('\\')]
    paths.push(['file:', '', '', ['Z:', folder, '水位.md'].join('%5C')].join('/'))
    const labels = []
    for (const path of paths) {
      const source = await run<SourceDocument>(root + '/stream', 'POST', {
        file: new File(['涨潮与退潮。'], path), stage: async () => {},
      })
      const page = await run<Citation>(root + '/' + source.id + '/pages/1', 'GET')
      labels.push([source.name, page.document])
    }
    const media = new FormData()
    const recording = ['', 'storage', folder, '海岸.mp4'].join('/')
    media.set('file', new File([Uint8Array.of(0)], recording))
    media.set('media', JSON.stringify({ name: recording, source: 'local', start: 0, cues: [{ start: 0, end: 1, text: '海岸' }] }))
    const track = await run<SourceDocument>('/' + id + '/media', 'POST', media)
    const bytes = Array.from(await run<Uint8Array>('/archive', 'GET', [id]))
    const workbench = await run<Workbench>('/' + id, 'GET')
    const pasted = await run<SourceDocument>(root, 'POST', { name, text: name })
    const citation = await run<Citation>(root + '/' + pasted.id + '/pages/1', 'GET')
    return {
      folder, bytes,
      recording: track.name === '海岸.mp4',
      uploaded: labels.every(([name, cited]) => name === cited) && labels.map(([name]) => name).join() === '潮汐.md,海流.md,观测.md,水位.md',
      clean: !JSON.stringify(workbench).includes(folder),
      pasted: citation.document === name && citation.page_text === name,
    }
  })
  const { bytes, folder, ...checks } = result
  expect(checks).toEqual({ uploaded: true, recording: true, clean: true, pasted: true })
  const archive = unzipSync(Uint8Array.from(bytes))
  for (const file of ['manifest.json', 'history.json']) {
    const data = Buffer.from(archive[file]).toString()
    expect(data.includes(folder)).toBe(false)
    for (const name of ['潮汐.md', '海流.md', '观测.md', '水位.md', '海岸.mp4']) expect(data).toContain(name)
  }
})

test('a failed upload shows the filename and failure without the local directory', async ({ page }) => {
  await page.goto('/')
  await openStudyActions(page)
  await page.getByRole('button', { name: '新建空间' }).click()
  await page.getByLabel('学科名称').fill('地理')
  await page.getByLabel('当前章节').fill('海洋')
  await page.getByRole('button', { name: '创建并进入' }).click()
  await expect(page.getByRole('heading', { name: '海洋' })).toBeVisible()
  await openPane(page, '资料与目录')
  const folder = crypto.randomUUID()
  const sources = page.getByRole('region', { name: '学习资料' })
  await sources.locator('input[data-import]').setInputFiles({
    name: ['', '', folder, '海潮.md'].join('\\'), mimeType: 'text/markdown', buffer: Buffer.alloc(0),
  })
  await expect(sources.getByRole('alert')).toContainText('UTF-8')
  expect((await sources.innerText()).includes(folder)).toBe(false)
  await expect(sources.getByText('海潮.md', { exact: true })).toBeVisible()
})

test('hub errors keep safe details, links and routes while removing filesystem locations', async ({ page, baseURL }) => {
  await page.goto('/')
  const space = await page.evaluate(async () => {
    const module = '/src/localVault.ts'
    const { localRequest } = await import(module) as typeof import('../src/localVault')
    return localRequest<Workbench>('', 'POST', { subject: '地理', chapter: '海洋' })
  })
  const folder = crypto.randomUUID()
  const report = 'HTTP 422 · https://materials.test/home/outline · ../docs/read.md · /api/spaces'
  const location = ['Z:', 'Study notes', folder, '潮汐.md'].join('\\')
  const uri = ['file:', '', '', 'home', folder, '潮汐.md'].join('/')
  const posix = ['', 'home', folder, '潮汐.md'].join('/')
  const share = ['', '', folder, 'share', '潮汐.md'].join('\\')
  let upload = ''
  const home = ['Z:', 'Users', folder + '.user'].join('\\')
  let detail = [report, location, uri, posix, share, home, ['', '', folder, 'folder', '潮汐.md'].join('/')].join('，')
  await page.route('**/api/health', route => route.fulfill({ json: { status: 'ok' } }))
  await page.route('**/api/spaces', route => route.request().method() === 'GET'
    ? route.fulfill({ json: [space] }) : route.fulfill({ status: 422, json: { detail } }))
  await page.route('**/api/spaces/' + space.id, route => route.fulfill({ json: space }))
  await page.route('**/documents', route => route.fulfill({ json: [] }))
  await page.route('**/documents/stream', route => {
    upload = route.request().postData()!
    return route.fulfill({ contentType: 'text/event-stream', body: 'event: failed\ndata: ' + JSON.stringify('I/O ' + share) + '\n\n' })
  })
  await openRightTab(page, '记忆与同步')
  await page.getByText('连接设置', { exact: true }).click()
  await page.getByLabel('服务器地址').fill(baseURL!)
  await Promise.all([page.waitForEvent('load'), page.getByRole('button', { name: '检查并连接' }).click()])
  await expect(page.getByRole('heading', { name: '海洋' })).toBeVisible()
  await openPane(page, '资料与目录')
  const sources = page.getByRole('region', { name: '学习资料' })
  await sources.locator('input[data-import]').setInputFiles({
    name: location, mimeType: 'text/markdown', buffer: Buffer.from('潮汐'),
  })
  const failed = sources.getByRole('alert')
  await expect(failed).toContainText('I/O')
  expect(upload.includes(folder)).toBe(false)
  expect(upload).toContain('filename="潮汐.md"')
  expect.soft((await failed.innerText()).includes(folder)).toBe(false)
  await openStudyActions(page)
  await page.getByRole('button', { name: '新建空间' }).click()
  await page.getByLabel('学科名称').fill('物理')
  await page.getByLabel('当前章节').fill('电场')
  const submit = page.getByRole('button', { name: '创建并进入' })
  await submit.click()
  const error = page.locator('form').filter({ has: submit }).getByRole('alert')
  await expect(error).toContainText(report)
  expect.soft((await error.innerText()).includes(folder)).toBe(false)
  detail = '目录重名，请更换名称。'
  await submit.click()
  await expect(error).toHaveText(detail)
})

test('restored file names reach readings, generated questions and exports without rewriting sync history', async ({ page, browser }) => {
  await page.goto('/')
  const source = await page.evaluate(async () => {
    const module = '/src/localVault.ts'
    const { localRequest: run } = await import(module) as typeof import('../src/localVault')
    const { id } = await run<Space>('', 'POST', { subject: '地理', chapter: '海洋' })
    const root = '/' + id
    const file = new File(['潮汐是指海水周期性涨落的现象。'], '海洋.md')
    await run(root + '/documents/stream', 'POST', { file, stage: async () => {} })
    const summary = await run<{ outline: object[] }>(root + '/study', 'GET')
    await run(root + '/study', 'PUT', { outline: summary.outline })
    const quiz = await run<Workbench>(root, 'PATCH', { study_mode: 'direct_test' })
    await run(root + '/submissions', 'POST', { ...quiz.draft, sheet: '?', confirm_submission: true })
    const { events, blobs } = await run<Archive>('/sync', 'GET')
    return { root, events: events.filter(e => e.space_id === id), blobs }
  })
  const peer = await browser.newPage()
  await peer.goto(page.url())
  const result = await peer.evaluate(async ({ root, events, blobs }) => {
    const module = '/src/localVault.ts'
    const { localRequest: run } = await import(module) as typeof import('../src/localVault')
    const folder = crypto.randomUUID()
    const name = ['', 'home', folder, '海洋.md'].join('/')
    const archive = { events: JSON.parse(JSON.stringify(events).replaceAll('海洋.md', name)), blobs }
    await run('/sync', 'PUT', archive)
    const docs = await run<SourceDocument[]>(root + '/documents', 'GET')
    const quiz = await run<Workbench>(root, 'GET')
    const deck = await run<unknown[]>(root + '/study/deck', 'GET')
    await run('/sync', 'PUT', archive)
    const synced = await run<Archive>('/sync', 'GET')
    return {
      label: docs[0].name === '海洋.md',
      quiz: quiz.result!.attempts.length === 1 && !JSON.stringify(quiz).includes(folder),
      deck: !JSON.stringify(deck).includes(folder), exported: deck.length > 0,
      original: synced.events.some(e => e.entity_kind === 'documents' && e.payload.name === name),
    }
  }, source)
  await peer.close()
  expect(result).toEqual({ label: true, quiz: true, deck: true, exported: true, original: true })
})
