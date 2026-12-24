import { expect, test, type Page } from '@playwright/test'
import { openStudyActions, openPane, openSettings } from './nav'

async function scan(page: Page, text: string, mimeType = 'image/png') {
  await page.goto('/')
  await openStudyActions(page)
  await page.getByRole('button', { name: '新建空间' }).click()
  await page.getByLabel('学科名称').fill('地理')
  await page.getByLabel('当前章节').fill('潮汐')
  await page.getByRole('button', { name: '创建并进入' }).click()
  await expect(page.getByRole('heading', { name: '潮汐' })).toBeVisible()
  await openPane(page, '资料与目录')
  const encoded = await page.evaluate(({ text, mimeType }) => {
    const canvas = document.createElement('canvas')
    canvas.width = 700
    canvas.height = 110
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = 'white'
    ctx.fillRect(0, 0, 700, 110)
    ctx.fillStyle = 'black'
    ctx.font = '52px Arial'
    ctx.fillText(text, 25, 73)
    return canvas.toDataURL(mimeType)
  }, { text, mimeType })
  const buffer = Buffer.from(encoded.split(',')[1], 'base64')
  await page.locator('input[data-import]').setInputFiles({ name: 'scan.' + mimeType.split('/')[1], mimeType, buffer })
  return { source: page.locator('[data-document]'), encoded }
}

test('offline OCR keeps drafts out of search and preserves confirmed LaTeX', async ({ page }, info) => {
  const external: string[] = []
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, route => {
    external.push(route.request().url())
    return route.abort()
  })
  const { source } = await scan(page, 'Ocean waves', 'image/webp')
  const draft = source.getByLabel('补录第 1 页')
  await expect(draft).toHaveValue(/Ocean waves/i, { timeout: 10000 })
  await expect(source).toContainText('0 个索引块')
  await page.screenshot({ path: info.outputPath('ocr.png') })
  await draft.fill('Waves $v = f\\lambda$')
  await source.getByText('保存补录').click()
  await expect(source).toContainText('1 个索引块')
  await source.getByText('进入精读').click()
  await expect(page.getByRole('article')).toContainText('Waves $v = f\\lambda$')
  expect(external).toEqual([])
})

test('Vision sends the previewed image once and requires explicit text confirmation', async ({ page }) => {
  const sent: string[] = []
  await page.route('https://vision.example/**', route => {
    const body = route.request().postDataJSON()
    if (body.messages[0].content !== 'Reply OK') {
      expect(body.model).toBe('large')
      sent.push(body.messages[0].content[1].image_url.url)
    }
    return route.fulfill({ json: { choices: [{ message: { content: 'Motion $F=ma$' } }] } })
  })
  const { source, encoded } = await scan(page, 'Ocean waves')
  await openSettings(page)
  const panel = page.getByRole('region', { name: '个人设置' })
  await panel.getByText('模型与检索', { exact: true }).click()
  await panel.getByLabel('服务地址').fill('https://vision.example/v1')
  await panel.getByLabel('主模型').fill('large')
  await panel.getByLabel('任务模型').fill('quick')
  await panel.getByRole('button', { name: '检查并保存' }).click()
  await expect(panel.getByRole('status')).toHaveText('连接成功，已保存。')
  await panel.getByRole('button', { name: '关闭设置' }).click()
  const preview = source.getByRole('region', { name: '图像外发预览' })
  const open = source.getByText('预览图像外发')
  await open.click({ timeout: 3500 })
  await expect(preview).toContainText('https://vision.example/v1 · large')
  await expect(preview.getByRole('img')).toHaveAttribute('src', encoded)
  await preview.getByText('取消外发').click()
  await open.click()
  expect(sent).toEqual([])
  await preview.getByText('授权并提取').click()
  await expect(source.getByLabel('补录第 1 页')).toHaveValue('Motion $F=ma$')
  await expect(source).toContainText('0 个索引块')
  expect(sent).toEqual([encoded])
})

test('VisualPractice records only cue-free verified attempts and blocks reusing revealed keys', async ({ page }) => {
  const { source } = await scan(page, 'North')
  const draft = source.getByLabel('补录第 1 页')
  await expect(draft).toHaveValue(/North/)
  await draft.fill('The largest ocean is Pacific.')
  await source.getByText('保存补录').click()
  await source.getByText('识图练习').click({ timeout: 3500 })
  const article = page.getByRole('article', { name: '识图练习' })
  await expect(article.getByRole('img')).toHaveCount(1)
  await expect(article).toContainText('独立练习')
  const claim = await article.getByRole('blockquote').innerText()
  await article.getByRole('button', { name: claim === 'The largest ocean is Pacific.' ? '一致' : '不一致', exact: true }).click()
  await expect(article).toContainText('回答正确')
  await article.getByRole('button', { name: '返回本章' }).click()
  await openPane(page, '资料与目录')
  await source.getByText('识图练习').click()
  await expect(article).toContainText('已看过答案')
  await expect(article.getByRole('button', { name: '一致', exact: true })).toHaveCount(0)
  const state = await page.evaluate(async () => {
    const { localRequest } = await import('../src/localVault.ts')
    const id = (await localRequest<{ id: string }[]>('', 'GET')).at(-1)!.id
    return localRequest<import('../src/api').Workbench>('/' + id, 'GET')
  })
  expect(state.personal_history).toHaveLength(1)
  expect(Object.values(state.personal_summary!.mastery)).toEqual(['verified_once'])
  const refreshed = await page.evaluate(async id => {
    const { localRequest } = await import('../src/localVault.ts')
    const { events } = await localRequest<import('../src/syncVault').Archive>('/sync', 'GET')
    const page = events.filter(e => e.space_id === id && e.entity_kind === 'units').at(-1)!
    const changed = { ...page, event_id: crypto.randomUUID(), hlc: [Date.now() + 1000, 0],
      payload: { ...page.payload, figure_hashes: [] }, blob_hashes: [] }
    await localRequest('/sync', 'PUT', { events: [changed], blobs: {} })
    return localRequest<import('../src/api').Workbench>('/' + id, 'GET')
  }, state.id)
  expect(refreshed.personal_summary!.evidence).toEqual({})
})

test('a visual claim stays suspended when an authored topic matches its page title', async ({ page }) => {
  await page.goto('/')
  const result = await page.evaluate(async path => {
    const { localRequest: run } = await import(path)
    const topic = 'scan.png · 第 1 页'
    const { id } = await run('', 'POST', { subject: 'Queues', chapter: topic })
    const root = '/' + id
    const diagram = new OffscreenCanvas(100, 100)
    diagram.getContext('2d')!.strokeRect(10, 10, 80, 40)
    const image = await diagram.convertToBlob()
    const scan = await run(root + '/documents/stream', 'POST', {
      file: new File([image], 'scan.png', { type: image.type }), stage: async () => {},
    })
    const unit = root + '/documents/' + scan.id + '/pages/1'
    await run(unit, 'PUT', { text: 'rear 指向下一空位。' })
    const book = await run(root + '/documents', 'POST', { name: 'Textbook', text: 'rear 指向队尾元素。' })
    await run(root + '/questions', 'POST', { document_id: book.id, page: 1, topic, prompt: 'Is rear the tail?',
      options: ['√', '×'], answer: '√', confirm: true })
    await run(root, 'PATCH', { active_convention: 'tail' })
    const { anchor, claim, batch } = await run(unit + '/visual', 'POST')
    return run(unit + '/visual', 'POST', { card: anchor, claim, batch, choice: '√' })
  }, '/src/localVault.ts')
  expect(result.mode).toBe('ungraded')
})

test('a visible answer turns an image question into guided reading', async ({ page }) => {
  const { source } = await scan(page, 'Pacific')
  await expect(source.getByLabel('补录第 1 页')).toHaveValue(/Pacific/i)
  await source.getByLabel('补录第 1 页').fill('The largest ocean is Pacific.')
  await source.getByText('保存补录').click()
  await source.getByText('识图练习').click({ timeout: 3500 })
  const article = page.getByRole('article', { name: '识图练习' })
  await expect(article).toContainText('引导阅读')
  await expect(article.getByRole('button', { name: '一致', exact: true })).toHaveCount(0)
})
