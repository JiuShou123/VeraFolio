import { execFileSync } from 'node:child_process'
import { expect, test as base, type Route } from '@playwright/test'
import { openPane, openRightTab } from './nav'

const test = base.extend<{ space: string }>({
  space: async ({ request }, use) => {
    const result = await request.post('/api/spaces', { data: { subject: '资料测试', chapter: '循环队列' } })
    const { id } = await result.json()
    try {
      await use(id)
    } finally {
      await request.delete('/api/spaces/' + id)
    }
  },
})

test('paste a personal chapter, edit its topics and save exclusions in this space', async ({
  page,
  space,
}) => {
  await page.goto('/?space=' + space)
  await openPane(page, '资料与目录')
  const materials = page.getByRole('region', { name: '学习资料' })
  await expect(materials).toBeVisible()
  await expect(materials).toContainText('仅在本地检索')
  await materials.getByRole('button', { name: '粘贴文字' }).click()
  await materials.getByLabel('资料名称').fill('习题小结')
  await materials.getByLabel('资料正文').fill('序言\nrear 指向尾元素\n\n循环队列\nrear 指向下一个空位')
  await materials.getByRole('button', { name: '导入文字' }).click()
  await expect(materials).toContainText('习题小结')
  await expect(materials).toContainText('共 2 页')
  await expect(materials.getByLabel('章节草稿')).toHaveValue('序言')
  await materials.getByLabel('章节草稿').fill('第三章')
  await materials.getByLabel('考点草稿').fill('队尾位置\n判满')
  await materials.getByLabel('排除第 1 页').check()
  await materials.getByRole('button', { name: '保存范围' }).press('Enter')
  await expect(materials).toContainText('已排除第 1 页')
  await page.reload()
  await openPane(page, '资料与目录')
  await materials.getByText('习题小结').click()
  await expect(materials.getByLabel('章节草稿')).toHaveValue('第三章')
  await expect(materials.getByLabel('考点草稿')).toHaveValue('队尾位置\n判满')
  await expect(materials.getByLabel('排除第 1 页')).toBeChecked()
})

test('upload a mixed PDF, correct a scan and retain typed text after a failed save', async ({
  page,
  space,
}) => {
  const buffer = execFileSync(
    'uv',
    [
      'run',
      '--locked',
      'python',
      '-c',
      `
import sys, pymupdf
with pymupdf.open() as pdf:
    pdf.new_page().insert_text((40, 40), "Queues")
    pdf.new_page()
    sys.stdout.buffer.write(pdf.tobytes())`,
    ],
    { cwd: '..' },
  )
  await page.goto('/?space=' + space)
  await openPane(page, '资料与目录')
  const materials = page.getByRole('region', { name: '学习资料' })
  await materials.getByRole('button', { name: '上传 PDF' }).click({ timeout: 3000 })
  const upload = materials.getByLabel('选择 PDF 文件')
  await upload.setInputFiles({ name: '讲义.pdf', mimeType: 'application/pdf', buffer })
  await materials.getByRole('button', { name: '导入 PDF' }).click()
  await expect(materials).toContainText('讲义.pdf')
  await expect(materials).toContainText('共 2 页')
  await expect(materials).toContainText('第 2 页未解析')
  const input = materials.getByLabel('补录第 2 页')
  await input.fill('队列采用先进先出规则')
  await page.route('**/pages/2', (route) => route.abort(), { times: 1 })
  const submit = materials.getByRole('button', { name: '保存补录' })
  await submit.click()
  await expect(materials.getByRole('alert')).toContainText('尚未保存')
  await expect(input).toHaveValue('队列采用先进先出规则')
  await submit.press('Enter')
  await expect(materials).toContainText('全部已解析')
  await expect(input).toHaveCount(0)
  await expect(materials.getByRole('alert')).toHaveCount(0)
})

test('follow up inline and withdraw the citation as soon as its page is excluded', async ({
  page,
  request,
  space,
}, info) => {
  const passage = '循环队列长度为 (rear - front + N) mod N。'
  await request.post('/api/spaces/' + space + '/documents', {
    data: { name: '个人笔记', text: '长度公式\n' + passage + '\n尾注' },
  })
  await page.goto('/?space=' + space)
  await openPane(page, '资料与目录')
  const question = page.getByRole('textbox', { name: '追问资料' })
  await expect(question).toBeVisible()
  await question.fill('rear')
  await question.press('Enter')
  const citation = page.getByRole('region', { name: '资料原文证据' })
  await expect(citation).toContainText('个人笔记 · 第 1 页')
  await expect(citation.locator('mark')).toHaveText(passage)
  if (page.viewportSize()!.width === 360) {
    const formula = citation.locator('mark')
    await expect(formula).toHaveCSS('overflow-x', 'auto')
    await formula.focus()
    await expect(formula).toBeFocused()
  }
  await citation.getByText('查看整页').click()
  await expect(citation.getByText('尾注', { exact: false })).toBeVisible()
  await page.screenshot({ path: info.outputPath('citation.png') })
  await page.getByRole('button', { name: /个人笔记/ }).click()
  await page.getByLabel('排除第 1 页').check()
  await page.getByRole('button', { name: '保存范围' }).click()
  await expect(citation).toHaveCount(0)
  await expect(page.getByText('已排除第 1 页')).toBeVisible()
  await question.press('Enter')
  await expect(page.getByText('当前资料无法确认', { exact: false })).toBeVisible()
  await expect(page.locator('mark')).toHaveCount(0)
  expect(await page.getByRole('main').evaluate((main) => main.scrollWidth <= main.clientWidth)).toBe(true)
})

for (const action of ['delete', 'exclude']) {
  test(`withdraw stale sources on ${action} before a failed refresh and retry without losing drafts`, async ({
    page, request, space,
  }) => {
    const url = '/api/spaces/' + space
    const passage = '取模运算保证下标不越界。'
    await request.post(url + '/documents', { data: { name: 'A 笔记', text: '循环队列\n下标\n' + passage } })
    await request.post(url + '/documents', { data: { name: 'B 笔记', text: '循环队列\n队列先进先出。' } })
    await page.goto('/?space=' + space)
    const card = page.getByRole('article', { name: '学习区' })
    await expect(card).toContainText(passage)
    const question = page.getByLabel('向 AI 追问')
    await question.fill('取模运算')
    await question.press('Enter')
    await expect(page.getByRole('region', { name: '外发预览' })).toContainText(passage)
    await openRightTab(page, '证据与图示')
    const evidence = page.getByRole('tabpanel', { name: '证据与图示' })
    await expect(evidence).toContainText(passage)
    await openPane(page, '资料与目录')
    const materials = page.getByRole('region', { name: '学习资料' })
    await materials.getByRole('button', { name: /A 笔记/ }).click()
    await materials.getByRole('button', { name: '粘贴文字' }).click()
    const draft = materials.getByLabel('资料正文')
    await draft.fill('未导入的笔记')

    let release!: () => void
    const blocked = new Promise<void>((resolve) => { release = resolve })
    await page.route(url, async (route) => {
      await blocked
      await route.fulfill({ status: 503 })
    }, { times: 1 })
    const refresh = page.waitForRequest(url)
    if (action === 'delete') {
      await materials.getByRole('button', { name: '删除资料', exact: true }).click()
      await materials.getByRole('button', { name: '永久删除资料' }).click()
    } else {
      await materials.getByLabel('排除第 1 页').check()
      await materials.getByRole('button', { name: '保存范围' }).click()
    }
    await refresh
    try {
      await expect(page.getByText(passage, { exact: false })).toHaveCount(0)
    } finally {
      release()
    }
    const retry = page.getByRole('button', { name: '重试刷新' })
    await expect(retry).toBeVisible()
    await expect(draft).toHaveValue('未导入的笔记')
    await openRightTab(page, '模型与隐私')
    await expect(page.getByRole('region', { name: '待外发片段' })).toHaveCount(0)
    await openRightTab(page, '证据与图示')
    await expect(page.getByText(passage, { exact: false })).toHaveCount(0)
    const flashed = await page.evaluateHandle((text) => {
      let seen = false
      const observer = new MutationObserver(() => { seen ||= document.body.textContent!.includes(text) })
      observer.observe(document.body, { childList: true, subtree: true, characterData: true })
      return () => {
        observer.disconnect()
        return seen
      }
    }, passage)
    await retry.click()
    await expect(evidence).toContainText('队列先进先出。')
    expect(await flashed.evaluate((seen) => seen())).toBe(false)
    await openPane(page, '学习主区')
    await expect(card).toContainText('队列先进先出。')
    await expect(question).toHaveValue('取模运算')
    await expect(page.getByRole('region', { name: '外发预览' })).toHaveCount(0)
    await expect(page.getByText(passage, { exact: false })).toHaveCount(0)
  })
}

test('a late page turn cannot restore an excluded passage or its citation', async ({ page, request, space }) => {
  const url = '/api/spaces/' + space
  const first = '队列先进先出。'
  const excluded = '取模运算保证下标不越界。'
  await request.post(url + '/documents', {
    data: { name: '个人笔记', text: '循环队列\n' + first + '\n\n下标\n' + excluded },
  })
  await page.goto('/?space=' + space)
  const card = page.getByRole('article', { name: '学习区' })
  await expect(card).toContainText(first)
  let capture!: (route: Route) => void
  const turn = new Promise<Route>((resolve) => { capture = resolve })
  await page.route(url, capture, { times: 1 })
  await page.getByRole('button', { name: '下一张' }).click()
  const route = await turn
  const response = await route.fetch()
  expect(response.ok()).toBe(true)

  await openPane(page, '资料与目录')
  await page.getByRole('button', { name: '个人笔记 共 2 页' }).click()
  await page.getByLabel('排除第 2 页').check()
  await page.getByRole('button', { name: '保存范围' }).click()
  await expect(page.getByText('已保存。', { exact: true })).toBeVisible()
  const mode = page.getByRole('button', { name: '先学后测' })
  await expect(mode).toBeDisabled()
  await route.fulfill({ response })
  await expect(mode).toBeEnabled()
  await expect(page.getByText(excluded, { exact: false })).toHaveCount(0)
  await openPane(page, '学习主区')
  await expect(card).toContainText(first)
  await openRightTab(page, '证据与图示')
  await expect(page.getByRole('tabpanel', { name: '证据与图示' })).toContainText(first)
})

test('cancel or confirm permanent removal of the selected document and space', async ({
  page,
  request,
  space,
}) => {
  await request.post('/api/spaces/' + space + '/documents', {
    data: { name: '私人讲义', text: '尾指针位置' },
  })
  await page.goto('/?space=' + space)
  await openPane(page, '资料与目录')
  await page.getByRole('button', { name: /私人讲义/ }).click()
  const remove = page.getByRole('button', { name: '删除资料', exact: true })
  await expect(remove).toBeVisible()
  await remove.click()
  await page.getByRole('button', { name: '取消删除' }).click()
  await expect(page.getByText('私人讲义')).toBeVisible()
  await remove.press('Enter')
  await page.getByRole('button', { name: '永久删除资料' }).press('Enter')
  await expect(page.getByText('私人讲义')).toHaveCount(0)
  await expect(page.getByLabel('追问资料')).toHaveCount(0)
  await page.getByRole('button', { name: '删除空间', exact: true }).click()
  await expect(page.getByText(/资料测试.*循环队列.*无法撤销/)).toBeVisible()
  await page.getByRole('button', { name: '永久删除空间' }).click()
  await expect(page.getByRole('banner')).toContainText('408')
  await page.goto('/?space=' + space)
  await expect(page.getByRole('alert')).toContainText('学习空间不存在')
})

test('an empty catalog still offers creation after the last space was deleted', async ({ page, request }) => {
  await page.route('**/api/spaces', (route) => route.fulfill({ json: [] }), { times: 1 })
  await page.goto('/')
  await expect(page.getByLabel('学科名称')).toBeVisible()
  await page.getByLabel('学科名称').fill('新空间')
  await page.getByLabel('当前章节').fill('开篇')
  const created = page.waitForResponse(
    (response) => response.url().endsWith('/api/spaces') && response.status() === 201,
  )
  await page.getByRole('button', { name: '创建并进入' }).click()
  const { id } = await (await created).json()
  try {
    await expect(page.getByRole('banner')).toContainText('新空间')
    await openPane(page, '资料与目录')
    await expect(page.getByRole('region', { name: '学习资料' })).toBeVisible()
  } finally {
    await request.delete('/api/spaces/' + id)
  }
})

test('T07 · an interrupted answer can be retried and checked against the source', async ({
  page,
  request,
  space,
}, info) => {
  await request.post('/api/spaces/' + space + '/documents', {
    data: { name: '笔记', text: '循环队列\n队列长度可用下标差表示。\n仅供本地阅读' },
  })
  await page.goto('/?space=' + space)
  const tutor = page.getByRole('region', { name: 'AI 辅导' })
  const input = tutor.getByLabel('向 AI 追问')
  await input.fill('队列长度')
  await input.press('Enter')
  const send = tutor.getByRole('button', { name: '授权并发送' })
  await expect(send).toBeVisible()
  await send.press('Enter')
  await expect(tutor.getByRole('status')).toContainText('正在生成，请稍候')
  await expect(tutor.getByRole('alert')).toContainText('模型服务中断')
  await expect(tutor.getByText('根据原文，')).toHaveCount(0)
  await expect(input).toHaveValue('队列长度')
  await tutor.getByRole('button', { name: '重试生成' }).press('Enter')
  await expect(tutor).toContainText('根据原文，队列长度可用下标差表示。')
  await expect(tutor.getByRole('alert')).toHaveCount(0)
  await expect(tutor.getByRole('region', { name: 'AI 回答' })).toBeFocused()
  await expect(tutor.getByRole('status')).toHaveText('回答完成')
  const source = tutor.getByRole('button', { name: '回到原文' })
  await page.keyboard.press('Tab')
  await expect(source).toBeFocused()
  await page.keyboard.press('Enter')
  const evidence = tutor.getByRole('region', { name: '原文证据' })
  await expect(evidence).toContainText('笔记 · 第 1 页')
  await expect(evidence.locator('mark')).toHaveText('队列长度可用下标差表示。')
  await page.screenshot({ path: info.outputPath('tutor-retry.png') })
  await evidence.getByRole('button', { name: '收起原文' }).press('Enter')
  await expect(source).toBeFocused()
  await page.reload()
  await openRightTab(page, '模型与隐私')
  await expect(page.getByText('本空间已授权外发')).toBeVisible()
  await openPane(page, '学习主区')
  await input.fill('队列长度')
  await input.press('Enter')
  await tutor.getByRole('button', { name: '确认发送' }).press('Enter')
  await expect(tutor.getByRole('button', { name: '取消生成' })).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(input).toBeFocused()
  await expect(tutor.getByRole('status')).toHaveText('回答完成')
  await expect(input).toBeFocused()
})

test('T01 · review the exact in-scope passages, then decline without granting access', async ({
  page,
  request,
  space,
}, info) => {
  const other = await request.post('/api/spaces', { data: { subject: '另一学科', chapter: '循环队列' } })
  const { id } = await other.json()
  const first = '队列长度可以用下标差表示。'
  const second = '队列长度公式 (rear - front + N) mod N。'
  const own = '/api/spaces/' + space + '/documents'
  try {
    await request.post('/api/spaces/' + id + '/documents', {
      data: { name: '讲义', text: '循环队列\n队列长度另一学科' },
    })
    const doc = await request.post(own, {
      data: { name: '讲义', text: '循环队列\n' + first + '\n仅本页备注\n\n队列长度排除页\n\n' + second },
    })
    await request.patch(own + '/' + (await doc.json()).id, {
      data: { chapter: '循环队列', topics: ['队列长度'], excluded_pages: [2] },
    })
    await page.goto('/?space=' + space)
    const question = page.getByRole('textbox', { name: '向 AI 追问' })
    await expect(question).toBeVisible()
    await question.fill('队列长度')
    await question.press('Enter')
    const preview = page.getByRole('region', { name: '外发预览' })
    await expect(preview).toBeFocused()
    await expect(preview).toContainText('本机演示（不联网）')
    await expect(preview).toContainText('openmind-test')
    await expect(preview).toContainText('讲义 · 第 1 页')
    await expect(preview).toContainText('讲义 · 第 3 页')
    await expect(preview.locator('blockquote')).toHaveCount(2)
    expect(await preview.locator('blockquote').allTextContents()).toEqual(expect.arrayContaining([first, second]))
    await expect(preview).not.toContainText(/排除页|另一学科|仅本页备注/)
    await expect(preview).toContainText('无法收回')
    expect(await page.getByRole('main').evaluate((main) => main.scrollWidth <= main.clientWidth)).toBe(true)
    await page.screenshot({ path: info.outputPath('consent-preview.png') })
    const passages = await preview.locator('blockquote').allTextContents()
    await openRightTab(page, '模型与隐私')
    const privacy = page.getByRole('tabpanel', { name: '模型与隐私' })
    const pending = privacy.getByRole('region', { name: '待外发片段' })
    await expect(pending).toContainText('本机演示（不联网）')
    await expect(pending).toContainText('openmind-test')
    await expect(pending).toContainText('讲义 · 第 1 页')
    await expect(pending).toContainText('讲义 · 第 3 页')
    expect(await pending.locator('blockquote').allTextContents()).toEqual(passages)
    await expect(pending).not.toContainText(/排除页|另一学科|仅本页备注/)
    await expect(pending.getByRole('button')).toHaveCount(0)
    await openPane(page, '学习主区')
    await preview.getByRole('button', { name: '取消外发' }).press('Enter')
    await expect(preview).toHaveCount(0)
    await expect(question).toBeFocused()
    await expect(question).toHaveValue('队列长度')
    await openRightTab(page, '模型与隐私')
    await expect(pending).toHaveCount(0)
    await openPane(page, '学习主区')
    await question.press('Enter')
    await expect(preview).toBeFocused()
    await page.getByLabel('切换学习空间').selectOption(id)
    await expect(page.getByRole('banner')).toContainText('另一学科')
    await openRightTab(page, '模型与隐私')
    await expect(pending).toHaveCount(0)
    await expect(privacy).not.toContainText(first)
    await page.getByLabel('切换学习空间').selectOption(space)
    await expect(page.getByRole('banner')).toContainText('资料测试')
    await page.reload()
    await openRightTab(page, '模型与隐私')
    await expect(page.getByText('本空间尚未授权外发')).toBeVisible()
    await expect(page.getByRole('button', { name: '撤销外发授权' })).toHaveCount(0)
  } finally {
    await request.delete('/api/spaces/' + id)
  }
})

test('only the latest preview can be sent, and cancelling never revives its predecessor', async ({
  page, request, space,
}) => {
  await request.post('/api/spaces/' + space + '/documents', {
    data: { name: '笔记', text: '循环队列\n队列长度可用下标差表示。' },
  })
  await page.goto('/?space=' + space)
  await page.getByRole('button', { name: '生成本页变式' }).click()
  const review = page.getByRole('region', { name: '外发预览' })
  const pending = page.getByRole('region', { name: '待外发片段' })
  await expect(review).toContainText('生成变式')
  await openRightTab(page, '模型与隐私')
  await expect(pending).toContainText('生成变式')
  await openPane(page, '学习主区')
  const question = page.getByLabel('向 AI 追问')
  await question.fill('队列长度')
  await question.press('Enter')
  await expect(page.getByRole('region', { name: 'AI 辅导' })).toContainText('问题 · 队列长度')
  await expect(review).toHaveCount(1)
  await expect(page.getByRole('button', { name: '授权并发送' })).toHaveCount(1)
  await openRightTab(page, '模型与隐私')
  await expect(pending).toHaveCount(1)
  await expect(pending).toContainText('问题 · 队列长度')
  await expect(pending).not.toContainText('生成变式')
  await openPane(page, '学习主区')
  await review.getByRole('button', { name: '取消外发' }).click()
  await expect(question).toBeFocused()
  await expect(review).toHaveCount(0)
  await expect(page.getByRole('button', { name: '授权并发送' })).toHaveCount(0)
  await openRightTab(page, '模型与隐私')
  await expect(pending).toHaveCount(0)
})

test('cancel a slow answer from the keyboard and revoke consent without losing local search', async ({
  page,
  request,
  space,
}, info) => {
  await request.post('/api/spaces/' + space + '/documents', {
    data: { name: '笔记', text: '循环队列\n空位判定需要核对约定。' },
  })
  await page.goto('/?space=' + space)
  const tutor = page.getByRole('region', { name: 'AI 辅导' })
  const input = tutor.getByLabel('向 AI 追问')
  const send = tutor.getByRole('button', { name: /^(授权并发送|确认发送)$/ })
  await input.fill('空位判定')
  await input.press('Enter')
  await expect(send).toHaveText('授权并发送')
  await expect(send).toHaveCSS('color', 'rgb(255, 255, 255)')
  await expect(send).toHaveCSS('background-color', 'rgb(24, 24, 27)')
  await send.press('Enter')
  await expect(tutor.getByRole('status')).toContainText('正在生成')
  const cancel = tutor.getByRole('button', { name: '取消生成' })
  await expect(cancel).toBeFocused()
  await cancel.press('Enter')
  await expect(tutor.getByRole('status')).toContainText('已取消生成')
  await expect(input).toBeFocused()
  await expect(input).toHaveValue('空位判定')
  await expect(tutor.getByRole('region', { name: 'AI 回答' })).toHaveCount(0)
  await input.press('Enter')
  await expect(send).toHaveText('确认发送')
  await expect(send).toHaveCSS('color', 'rgb(255, 255, 255)')
  await expect(send).toHaveCSS('background-color', 'rgb(24, 24, 27)')
  await send.scrollIntoViewIfNeeded()
  await page.screenshot({ path: info.outputPath('confirm-preview.png') })
  await openRightTab(page, '模型与隐私')
  await page.getByRole('button', { name: '撤销外发授权' }).press('Enter')
  await expect(page.getByText('本空间尚未授权外发')).toBeVisible()
  await openPane(page, '学习主区')
  await expect(tutor.getByRole('button', { name: '确认发送' })).toHaveCount(0)
  await page.reload()
  await openRightTab(page, '模型与隐私')
  await expect(page.getByText('本空间尚未授权外发')).toBeVisible()
  await openPane(page, '资料与目录')
  await page.getByLabel('追问资料').fill('空位判定')
  await page.getByRole('button', { name: '查原文' }).click()
  await expect(page.getByRole('region', { name: '资料原文证据' })).toContainText('空位判定需要核对约定。')
})

test('generate a practice-only variant from a personal card, pause and resume with the same pick', async ({
  page,
  request,
  space,
}, info) => {
  await request.post('/api/spaces/' + space + '/documents', {
    data: { name: '个人笔记', text: '循环队列\n取模运算保证下标不越界。\n\n下一页的讲义' },
  })
  await page.goto('/?space=' + space)
  const generate = page.getByRole('button', { name: '生成本页变式' })
  await expect(generate).toBeVisible()
  await generate.press('Enter')
  const review = page.getByRole('region', { name: '外发预览' })
  await expect(review).toContainText('生成变式')
  await expect(review).toContainText('个人笔记 · 第 1 页')
  await expect(review).toContainText('取模运算保证下标不越界。')
  await expect(review).not.toContainText('下一页的讲义')
  await review.getByRole('button', { name: '授权并发送' }).press('Enter')
  await expect(page.getByRole('button', { name: '取消生成' })).toBeVisible()
  const card = page.getByRole('region', { name: '变式练习' })
  await expect(card).toContainText('根据原文，以下哪项与资料一致？', { timeout: 9000 })
  await expect(card).toContainText('待核验 · 仅供练习')
  await expect(card).not.toContainText('参考答案')
  await card.getByRole('button', { name: '提示 1' }).press('Enter')
  await expect(card).toContainText('第 1 步')
  await card.getByRole('radio').first().press('Space')
  await expect(card).toContainText('已保存')
  await card.getByRole('button', { name: '返回资料' }).press('Enter')
  const resume = page.getByRole('button', { name: '继续本页练习' })
  await expect(resume).toBeFocused()
  await expect(page.getByRole('article')).toContainText('取模运算保证下标不越界。')
  const ask = page.getByLabel('向 AI 追问')
  await ask.fill('取模运算')
  await ask.press('Enter')
  await expect(review).toContainText('取模运算保证下标不越界。')
  await review.getByRole('button', { name: '取消外发' }).press('Enter')
  await resume.press('Enter')
  await expect(card.getByRole('radio').first()).toBeChecked()
  await expect(card).toContainText('第 1 步')
  await page.reload()
  await expect(card.getByRole('radio').first()).toBeChecked()
  await card.getByRole('button', { name: '提交这题' }).press('Enter')
  await expect(card).toContainText('参考答案 A')
  await expect(card).not.toContainText(/标准答案|复测通过|暂时掌握/)
  await card.getByRole('button', { name: '回到原文' }).press('Enter')
  await expect(card.locator('mark')).toContainText('取模运算保证下标不越界。')
  expect(await page.getByRole('main').evaluate((main) => main.scrollWidth <= main.clientWidth)).toBe(true)
  await page.screenshot({ path: info.outputPath('personal-variant.png') })
})
