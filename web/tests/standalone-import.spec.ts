import { expect, test, type Page } from '@playwright/test'
import { openPane, openRightTab } from './nav'
import { lessons } from './formats'

async function enter(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: '新建空间' }).click()
  await page.getByLabel('学科名称').fill('地理')
  await page.getByLabel('当前章节').fill('潮汐')
  await page.getByRole('button', { name: '创建并进入' }).click()
  await expect(page.getByRole('heading', { name: '潮汐' })).toBeVisible()
  await openPane(page, '资料与目录')
}

test('a multi-file import reports real stages and isolates retry and removal', async ({ page }) => {
  await enter(page)
  const stages = await page.evaluateHandle(() => {
    const seen = new Set<string>()
    new MutationObserver(records => {
      for (const record of records) {
        if (record.oldValue) seen.add(record.oldValue)
        for (const el of document.querySelectorAll('[data-stage]')) seen.add(el.getAttribute('data-stage')!)
      }
    }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeOldValue: true, attributeFilter: ['data-stage'] })
    return seen
  })
  const materials = page.getByRole('region', { name: '学习资料' })
  await materials.locator('input[data-import]').setInputFiles([
    { name: 'bad.docx', mimeType: 'application/octet-stream', buffer: Buffer.from('broken') },
    { name: 'good.md', mimeType: 'text/markdown', buffer: Buffer.from('海洋潮汐。\n\n月球引力。') },
  ], { timeout: 4000 })
  const source = materials.locator('[data-document]')
  await expect(source).toContainText('good.md')
  await expect(source).toContainText('2 个单元')
  await expect(source).toContainText('0 幅插图')
  await expect(source).toContainText('2 个索引块')
  const failed = materials.locator('[data-stage=failed]')
  await expect(failed).toContainText('bad.docx')
  await expect(failed.getByRole('alert')).toContainText('失败')
  expect(await stages.evaluate(seen => [...seen])).toEqual(expect.arrayContaining(
    ['reading', 'parsing', 'extracting', 'chunking', 'indexing', 'ready', 'failed'],
  ))
  await failed.getByRole('button', { name: '重试' }).click()
  await expect(failed).toContainText('第 2 次')
  await failed.getByRole('button', { name: '移除' }).click()
  await expect(failed).toHaveCount(0)
  await expect(source).toHaveCount(1)
  await source.getByRole('button', { name: '直接测验' }).click()
  await expect(page.getByLabel('批量作答')).toBeVisible()
  await expect(page.locator('main')).not.toContainText('bad.docx')
})

test('a declined file never grants permission or blocks the next file', async ({ page }) => {
  await enter(page)
  const sent: string[] = []
  await page.route('https://vectors.example/**', route => {
    if (route.request().method() === 'GET') return route.fulfill({ json: { result: { collections: [] } } })
    const { points } = route.request().postDataJSON()
    if (points) sent.push(points[0].id)
    return route.fulfill({ json: { result: points ? { status: 'completed' } : true } })
  })
  await page.evaluate(async () => {
    const { localRequest } = await import('../src/localVault.ts')
    const spaces = await localRequest<{ id: string }[]>('', 'GET')
    await localRequest('/' + spaces.at(-1)!.id + '/retrieval', 'PUT', {
      provider: 'local', backend: 'qdrant', address: 'https://vectors.example', secret: 'synthetic',
    })
  })
  const materials = page.getByRole('region', { name: '学习资料' })
  await materials.locator('input[data-import]').setInputFiles(['Private notes', 'Public notes'].map(name => ({
    name: name + '.md', mimeType: 'text/markdown', buffer: Buffer.from(name),
  })))
  await expect(materials.getByRole('blockquote')).toHaveText('Private notes')
  await materials.getByText('取消外发').click()
  await expect(materials.getByRole('blockquote')).toHaveText('Public notes')
  expect(sent).toHaveLength(0)
  await materials.getByText('仅授权本次请求').click()
  await expect(materials.locator('[data-document]')).toContainText('Public notes.md')
  await expect(materials.locator('[data-stage=failed]')).toContainText('Private notes.md')
  expect(sent).toHaveLength(1)
})

test('a persisted textbook figure follows the cited unit and disappears on exclusion', async ({ page }) => {
  await enter(page)
  const materials = page.getByRole('region', { name: '学习资料' })
  await materials.locator('input[data-import]').setInputFiles(lessons()[0])
  await expect(materials.locator('[data-document]')).toContainText('1 幅插图')
  await page.reload()
  const article = page.getByRole('article', { name: '学习区' })
  const image = article.getByRole('img', { name: /lesson.docx/ })
  await expect(image).toHaveCount(1)
  await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(128)
  await article.getByRole('button', { name: '回到原文' }).click()
  await expect(article.getByRole('region', { name: '原文证据' }).getByRole('img')).toBeVisible()
  await openRightTab(page, '证据与图示')
  await expect(page.getByRole('tabpanel', { name: '证据与图示' }).getByRole('img')).toBeVisible()
  await openPane(page, '资料与目录')
  await materials.getByRole('button', { name: /lesson.docx/ }).click()
  await materials.getByLabel('排除第 1 页').check()
  await materials.getByRole('button', { name: '保存范围' }).click()
  await expect(materials).toContainText('已排除第 1 页')
  await openPane(page, '学习主区')
  await expect(article).toContainText('Moon and ocean')
  await expect(page.locator('img:not([src^="/brand/"])')).toHaveCount(0)
})

test('a slide label selects the exact reading and search anchor', async ({ page }) => {
  await enter(page)
  const materials = page.getByRole('region', { name: '学习资料' })
  await materials.locator('input[data-import]').setInputFiles(lessons()[1])
  await materials.getByRole('button', { name: /lesson.pptx/ }).click()
  await materials.getByLabel('阅读起点').selectOption({ label: 'Slide 2' })
  await materials.getByText('进入精读').click()
  const article = page.getByRole('article', { name: '学习区' })
  await expect(article).toContainText('Moon and ocean')
  await article.getByRole('button', { name: '回到原文' }).click()
  await expect(article.getByRole('region', { name: '原文证据' })).toContainText('Slide 2')
  await openPane(page, '资料与目录')
  await materials.getByLabel('追问资料').fill('Diagram')
  await materials.getByText('查原文').click()
  const hit = materials.getByRole('region', { name: '资料原文证据' }).first()
  await expect(hit).toContainText('Slide 1')
  await expect(hit.getByRole('img')).toBeVisible()
  await materials.getByLabel('排除 Slide 1').check()
  await materials.getByText('保存范围').click()
  await expect(hit).toHaveCount(0)
  await expect(materials).toContainText('已排除 Slide 1')
  await materials.getByText('直接测验').click()
  await expect(page.getByRole('article')).toContainText('Slide 2')
  await expect(page.getByRole('article')).not.toContainText('Slide 1')
})

test('a scan keeps its image but enters the index only after text confirmation', async ({ page }) => {
  await enter(page)
  const materials = page.getByRole('region', { name: '学习资料' })
  await materials.locator('input[data-import]').setInputFiles(lessons().at(-1)!)
  const source = materials.locator('[data-document]')
  await expect(source).toContainText('0 个索引块')
  await expect(source.getByText('直接测验')).toHaveCount(0)
  await expect(source.getByRole('img', { name: /tides.png/ })).toBeVisible()
  await source.getByLabel('补录第 1 页').fill('Moon and ocean')
  await source.getByText('保存补录').click()
  await expect(source).toContainText('1 个索引块')
  await source.getByText('进入精读').click()
  await expect(page.getByRole('article')).toContainText('Moon and ocean')
  await expect(page.getByRole('article').getByRole('img')).toBeVisible()
})

test('the quiz shortcut uses that source and keeps sibling indexes intact', async ({ page }) => {
  await enter(page)
  const materials = page.getByRole('region', { name: '学习资料' })
  await materials.locator('input[data-import]').setInputFiles(['Tides', 'Currents'].map(name => ({
    name: name + '.md', mimeType: 'text/markdown', buffer: Buffer.from(name + ' and the ocean'),
  })))
  const sources = materials.locator('[data-document]')
  await expect(sources).toHaveCount(2)
  await sources.filter({ hasText: 'Currents.md' }).getByText('直接测验').click()
  const article = page.getByRole('article')
  await expect(article).toContainText('Currents.md')
  await expect(article).not.toContainText('Tides.md')
  await page.getByRole('button', { name: '回到讲解' }).click()
  await openPane(page, '资料与目录')
  await expect(sources.filter({ hasText: 'Tides.md' })).toContainText('1 个索引块')
})

test('shared figures survive a sibling deletion but cannot be read through revoked anchors', async ({ page }) => {
  await page.goto('/')
  const [doc, deck] = lessons()
  const result = await page.evaluate(async files => {
    const { localRequest } = await import('../src/localVault.ts')
    const { id } = await localRequest<{ id: string }>('', 'POST', { subject: '海洋', chapter: '潮汐' })
    const path = '/' + id + '/documents'
    const documents = []
    for (const [name, encoded] of files) {
      const file = new File([Uint8Array.from(atob(encoded), ch => ch.charCodeAt(0))], name)
      documents.push(await localRequest<import('../src/api').SourceDocument>(path + '/stream', 'POST', {
        file, stage: async () => {},
      }))
    }
    const [first, second] = documents.map(d => path + '/' + d.id)
    const image = '/pages/1/figures/' + documents[0].figure_hashes[0][0]
    const read = (doc: string) => localRequest<string>(doc + image, 'GET')
    const original = await read(first)
    await localRequest(first, 'DELETE')
    const deleted = await read(first).then(() => false, () => true)
    const retained = await read(second) === original
    await localRequest(second, 'PATCH', { excluded_pages: [1] })
    const excluded = await read(second).then(() => false, () => true)
    await localRequest(second, 'PATCH', { excluded_pages: [] })
    await localRequest('/' + id, 'PATCH', { study_mode: 'direct_test' })
    const blocked = await read(second).then(() => false, () => true)
    const catalog = await localRequest<import('../src/api').SourceDocument[]>(path, 'GET')
    return { deleted, retained, excluded, blocked, hashes: catalog[0].figure_hashes }
  }, [doc, deck].map(f => [f.name, f.buffer.toString('base64')]))
  expect(result).toEqual({ deleted: true, retained: true, excluded: true, blocked: true, hashes: [[], []] })
})
