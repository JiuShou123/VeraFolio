import { test, expect, type Page, type Locator } from '@playwright/test'
import { openPane } from './nav'

const notes = '定义：速度是位移随时间的变化率。约定：向东为正。公式 v=s/t。注意 t 不能为零。再看 v=s/t。'

async function reading(page: Page, content = notes + '\n\n另一页的内容。') {
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await button('新建空间').click()
  await page.getByLabel('学科名称').fill('物理')
  await page.getByLabel('当前章节').fill('运动')
  await button('创建并进入').click()
  await expect(page.getByRole('heading', { name: '运动' })).toBeVisible()
  await openPane(page, '资料与目录')
  await button('粘贴文字').click()
  await page.getByLabel('资料名称').fill('运动讲义')
  await page.getByLabel('资料正文').fill(content)
  await button('导入文字').click()
  await expect(page.getByText('已导入，请核对学习范围。')).toBeVisible()
  await openPane(page, '学习主区')
  return button
}

async function selectFormula(passage: Locator) {
  await passage.evaluate(el => {
    const start = el.textContent!.lastIndexOf('v=s/t')
    window.getSelection()!.setBaseAndExtent(el.firstChild!, start, el.firstChild!, start + 5)
  })
}

test('a selection stays silent until read aloud, and stop cancels playback', async ({ page }) => {
  await page.addInitScript(() => {
    speechSynthesis.speak = value => { document.title = value.text }
    speechSynthesis.cancel = () => { document.title = 'Stopped' }
  })
  const button = await reading(page)
  const before = await page.title()
  await selectFormula(page.getByRole('article').getByText(notes))
  await expect(button('微追问')).toBeVisible()
  await expect(page).toHaveTitle(before)
  await button('朗读').click()
  await expect(page).toHaveTitle('v=s/t')
  await button('停止').click()
  await expect(page).toHaveTitle('Stopped')
})

test('Little Tutor keeps repeated formulas in separate local threads after reload', async ({ page }) => {
  const button = await reading(page)
  const passage = page.getByRole('article').getByText(notes, { exact: true })
  const thread = page.getByRole('region', { name: '划词微追问' })
  await selectFormula(passage)
  await button('微追问').click()
  await thread.getByLabel('选段疑问').fill('时间可以为零吗？')
  await thread.getByRole('button', { name: '查本页' }).click()
  await expect(thread).toContainText('注意 t 不能为零。')
  await button('转闪卡').click()
  await expect(button('已转闪卡')).toBeVisible()
  await page.reload()
  await selectFormula(passage)
  await button('微追问').click()
  await expect(thread).toContainText('时间可以为零吗？')
  await expect(button('已转闪卡')).toBeVisible()
  await passage.evaluate(el => {
    const start = el.textContent!.indexOf('v=s/t')
    window.getSelection()!.setBaseAndExtent(el.firstChild!, start, el.firstChild!, start + 5)
  })
  await button('微追问').click()
  await expect(thread.getByLabel('选段疑问')).toBeVisible()
  await expect(thread).not.toContainText('时间可以为零吗？')
  await expect(button('转闪卡')).toBeVisible()
})

test('summary compiles only approved units, then withdraws a stale section without losing the rest', async ({ page }) => {
  const button = await reading(page)
  await openPane(page, '资料与目录')
  await button('资料信息汇总').click()
  const summary = page.getByRole('region', { name: '资料信息汇总' })
  await expect(summary).not.toContainText('v=s/t')
  await summary.getByLabel('小节标题 1').fill('速度和方向')
  await button('按大纲生成').click()
  await expect(summary).toContainText('速度和方向')
  for (const kind of ['核心定义', '教材约定', '公式', '边界易错点']) await expect(summary).toContainText(kind)
  await selectFormula(summary.getByText('公式 v=s/t。', { exact: true }))
  await summary.getByRole('button', { name: '微追问' }).click()
  await expect(summary.getByRole('region', { name: '划词微追问' })).toContainText('v=s/t')
  await summary.getByRole('button', { name: '回到原文' }).first().click()
  await expect(summary.getByRole('region', { name: '原文证据' })).toContainText(notes)
  await page.reload()
  await openPane(page, '资料与目录')
  await button('资料信息汇总').click()
  await expect(summary).toContainText('速度和方向')
  await openPane(page, '资料与目录')
  const source = page.getByRole('button', { name: /运动讲义.*共 2 页/ })
  if (await source.getAttribute('aria-expanded') === 'false') await source.click()
  await page.getByLabel('排除第 1 页').check()
  await button('保存范围').click()
  await expect(page.getByText('已排除第 1 页')).toBeVisible()
  await openPane(page, '学习主区')
  await expect(summary).toContainText('来源已变化')
  await expect(summary).not.toContainText('v=s/t')
  await button('刷新小节').click()
  await expect(summary).not.toContainText('速度和方向')
  await expect(summary).toContainText('另一页的内容。')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width)
})

test('only a confirmed micro question and its quote leave the device', async ({ page }) => {
  const sent: string[] = []
  await page.route('https://micro.example/**', route => {
    const messages = route.request().postDataJSON().messages
    if (messages[0].content !== 'Reply OK') sent.push(messages[1].content)
    return route.fulfill({ json: { choices: [{ message: { content: 'Time cannot be zero.' } }] } })
  })
  const button = await reading(page)
  await button('设置').first().click()
  const panel = page.getByRole('region', { name: '个人设置' })
  await panel.getByLabel('模型输出语言').selectOption('en-US')
  await panel.getByText('中间件', { exact: true }).click()
  await panel.getByLabel('服务地址').fill('https://micro.example/v1')
  await panel.getByLabel('主模型').fill('large')
  await panel.getByLabel('任务模型').fill('quick')
  await button('检查并保存').click()
  await expect(panel).toContainText('连接成功，已保存。')
  await button('关闭设置').click()
  await selectFormula(page.getByRole('article').getByText(notes))
  await button('微追问').click()
  const thread = page.getByRole('region', { name: '划词微追问' })
  await thread.getByLabel('选段疑问').fill('Which values of t?')
  await button('预览选段外发').click()
  await expect(thread).toContainText('https://micro.example/v1')
  await expect(thread).toContainText('large')
  await thread.getByLabel('选段疑问').fill('Can t be zero?')
  await expect(button('仅发送本次')).toHaveCount(0)
  await button('预览选段外发').click()
  expect(sent).toEqual([])
  await button('仅发送本次').click()
  await expect(thread).toContainText('Time cannot be zero.')
  expect(sent.map(body => JSON.parse(body))).toEqual([{ query: 'Can t be zero?', quote: 'v=s/t' }])
  await page.reload()
  await selectFormula(page.getByRole('article').getByText(notes))
  await button('微追问').click()
  await expect(thread).toContainText('Time cannot be zero.')
  expect(sent).toHaveLength(1)
})

for (const prefix of ['verafolio', 'openmind'])
test(prefix + ' widget preserves the following selection offset and renders in the approved summary', async ({ page }) => {
  const widget = '<label>速度<input type="range"></label><button type="reset">重置</button>'
  const button = await reading(page, '🛰️ 位移\n```' + prefix + '-html\n' + widget + '\n```\n公式 v=s/t。')
  await selectFormula(page.getByRole('article').getByText('公式 v=s/t。'))
  await button('转闪卡').click()
  await expect(button('已转闪卡')).toBeVisible()
  await openPane(page, '资料与目录')
  await button('资料信息汇总').click()
  await button('按大纲生成').click()
  const summary = page.getByRole('region', { name: '资料信息汇总' })
  await expect(summary.locator('iframe[title="Interactive HTML"]')).toHaveAttribute('sandbox', 'allow-scripts')
  await selectFormula(summary.getByText('公式 v=s/t。', { exact: true }))
  await summary.getByRole('button', { name: '微追问' }).click()
  await expect(summary.getByRole('button', { name: '已转闪卡' })).toBeVisible()
})

test('LocalVault gates summary and quote records by scope, source fingerprint, space and pending quiz', async ({ page }) => {
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const module = '/src/localVault.ts'
    const { localRequest } = await import(module) as typeof import('../src/localVault')
    const create = () => localRequest<{ id: string }>('', 'POST', { subject: 'A', chapter: 'B' })
    const root = '/' + (await create()).id
    const other = '/' + (await create()).id
    const doc = await localRequest<{ id: string }>(root + '/documents', 'POST', { name: 'A', text: '速度 v=s/t。' })
    const path = root + '/study'
    const { outline } = await localRequest<import('../src/study').StudySummary>(path, 'GET')
    await localRequest(path, 'PUT', { outline })
    const { fingerprint, document_id, unit_index } = outline[0]
    const anchor = { fingerprint, document_id, unit_index, quote: 'v=s/t', field: 'source', start: 3 }
    const denied = (p: Promise<unknown>) => p.then(() => false, () => true)
    const snapshot = await Promise.all([
      denied(localRequest(path, 'PUT', { outline: [{ ...outline[0], fingerprint: '0'.repeat(64) }] })),
      denied(localRequest(other + '/study/selection', 'POST', { anchor })),
      denied(localRequest(path + '/selection', 'POST', { anchor: { ...anchor, start: 0 } })),
    ])
    const revise = (chapter: string) => localRequest(root + '/documents/' + doc.id, 'PATCH',
      { excluded_pages: [], chapter, topics: ['C'] })
    await revise('other')
    const removed = await localRequest<import('../src/study').StudySummary>(path, 'GET')
    await revise('B')
    await localRequest(root, 'PATCH', { study_mode: 'direct_test' })
    return {
      snapshot, stale: removed.sections[0].stale, active: removed.outline.length,
      quiz: await denied(localRequest(path, 'GET')),
      quote: await denied(localRequest(path + '/selection', 'POST', { anchor })),
    }
  })
  expect(result).toEqual({ snapshot: [true, true, true], stale: true, active: 0, quiz: true, quote: true })
})

test('synced demo formulas retain their threads and flashcards as imported pages change', async ({ page, browser }) => {
  await page.goto('/')
  const path = '/src/localVault.ts'
  const seed = await page.evaluate(async path => {
    const { localRequest: run } = await import(path)
    const [{ id }] = await run('', 'GET')
    const url = '/' + id + '/study'
    const { id: doc } = await run('/' + id + '/documents', 'POST', { name: 'Notes', text: 'Formula x=1.' })
    const { outline } = await run(url, 'GET')
    await run(url, 'PUT', { outline })
    const { fingerprint } = outline.find((o: { document_id: string; unit_index: number }) =>
      o.document_id === id && o.unit_index === 2)
    const anchor = { document_id: id, unit_index: 2, fingerprint, field: 'formula', start: 0, quote: 'rear' }
    await run(url + '/selection', 'POST', { anchor, query: '指向哪里？', flashcard: true })
    return { url, doc, anchor, archive: await run('/sync', 'GET') }
  }, path)
  const peer = await browser.newPage()
  await peer.goto(page.url())
  const result = await peer.evaluate(async ({ path, seed: { url, doc, anchor, archive } }) => {
    const { localRequest: run } = await import(path)
    await run('/sync', 'PUT', archive)
    const { turns, saved } = await run(url + '/selection', 'POST', { anchor })
    const unit = archive.events.find((e: { entity_kind: string }) => e.entity_kind === 'units')
    const update = { ...unit, event_id: crypto.randomUUID(), hlc: [Date.now() + 1, 0],
      payload: { ...unit.payload, text: 'Formula x=2.' } }
    await run('/sync', 'PUT', { events: [update], blobs: {} })
    const section = (s: { document_id: string }) => s.document_id === doc
    const stale = (await run(url, 'GET')).sections.find(section)
    const refreshed = (await run(url, 'PATCH', { id: stale.id })).sections.find(section)
    return { saved, queries: turns.map((t: { query: string }) => t.query), stale, refreshed }
  }, { path, seed })
  await peer.close()
  expect(result.saved).toBe(true)
  expect(result.queries).toEqual(['指向哪里？'])
  expect(result.stale).toMatchObject({ stale: true, citation: null, blocks: [] })
  expect(result.refreshed.blocks[0].text).toBe('Formula x=2.')
})
