import { expect, test } from '@playwright/test'

test('two live passages can be compared and locked in this space, then excluded or removed', async ({
  page,
  request,
}, info) => {
  const created = await request.post('/api/spaces', { data: { subject: '技术手册', chapter: '核对约定' } })
  const { id } = await created.json()
  const url = '/api/spaces/' + id
  try {
    await request.post(url + '/documents', { data: { name: '教材', text: 'rear 指向队尾元素。' } })
    await page.goto('/?space=' + id)
    const conflict = page.getByRole('region', { name: '教材约定冲突' })
    await expect(conflict).toHaveCount(0)
    await page.getByRole('button', { name: '粘贴文字' }).click()
    await page.getByLabel('资料名称').fill('讲义')
    await page.getByLabel('资料正文').fill('序言\n\nrear 指向下一个空位。')
    await page.getByRole('button', { name: '导入文字' }).press('Enter')
    await expect(conflict).toContainText('暂停计分')
    await expect(conflict).not.toContainText(/循环队列|判空|判满/)
    await expect(page.getByRole('figure')).toHaveCount(0)
    await expect(conflict).toContainText('教材 · 第 1 页')
    await expect(conflict).toContainText('讲义 · 第 2 页')
    const passages = conflict.locator('blockquote')
    await expect(passages).toHaveText(['rear 指向队尾元素。', 'rear 指向下一个空位。'])
    const [a, b] = await passages.evaluateAll((items) => items.map((p) => p.getBoundingClientRect()))
    if (page.viewportSize()!.width === 1440) expect(a.right).toBeLessThan(b.left)
    else expect(a.bottom).toBeLessThan(b.top)
    expect(await page.getByRole('main').evaluate((m) => m.scrollWidth <= m.clientWidth)).toBe(true)
    await conflict.scrollIntoViewIfNeeded()
    await page.screenshot({ path: info.outputPath('conflict.png') })
    await conflict.getByRole('button', { name: '采用队尾元素' }).press('Enter')
    await expect(conflict).toContainText('已采用队尾元素')
    await expect(page.getByRole('banner')).toContainText('技术手册')
    await expect(page.getByRole('figure')).toHaveCount(0)
    await page.reload()
    await expect(conflict).toContainText('已采用队尾元素')
    await page.getByRole('button', { name: /讲义.*共 2 页/ }).click()
    const exclude = page.getByLabel('排除第 2 页')
    await exclude.check()
    await page.getByRole('button', { name: '保存范围' }).click()
    await expect(conflict).toHaveCount(0)
    await exclude.uncheck()
    await page.getByRole('button', { name: '保存范围' }).click()
    await expect(conflict).toContainText('暂停计分')
    await page.getByRole('button', { name: '删除资料', exact: true }).click()
    await page.getByRole('button', { name: '永久删除资料' }).click()
    await expect(conflict).toHaveCount(0)
  } finally {
    await request.delete(url)
  }
})

test('T05 suspends the three affected questions, then regrades the same answers on each choice', async ({
  page,
  request,
}, info) => {
  const [sample] = await (await request.get('/api/spaces')).json()
  const url = '/api/spaces/' + sample.id
  const documents = []
  try {
    for (const [name, text] of [
      ['课本', 'rear 指向队尾。'],
      ['手记', 'rear 指向下一写入位。'],
    ]) {
      const response = await request.post(url + '/documents', { data: { name, text } })
      documents.push((await response.json()).id)
    }
    await page.goto('/')
    const conflict = page.getByRole('region', { name: '教材约定冲突' })
    await expect(conflict).toContainText('暂停计分')
    await page.getByRole('button', { name: '直接测' }).click()
    await page.getByLabel('批量作答').fill('A?,D,B,B,C')
    await expect(conflict).toHaveCount(0)
    await expect(page.getByText(/课本|手记/)).toHaveCount(0)
    await page.getByRole('button', { name: '确认交卷' }).press('Enter')
    const summary = page.getByRole('region', { name: '交卷摘要' })
    await expect(summary).toContainText('答对 1 · 答错 1')
    await expect(summary).toContainText('暂停计分 3')
    await expect(summary.getByRole('link')).toHaveText([/共享栈.*待补/, /栈的先进后出.*待独立验证/])
    const length = page.locator('#queue-length')
    await expect(length).toContainText('暂停计分')
    await expect(length).not.toContainText(/答错|标准答案/)
    await expect(length).toContainText('你的选择 C · 4')
    await expect(length.getByRole('button', { name: '提出异议' })).toHaveCount(0)
    await conflict.getByRole('button', { name: '采用队尾元素' }).press('Enter')
    await expect(summary).toContainText('答对 4 · 答错 1')
    await expect(length).toContainText('标准答案 C · 4')
    await expect(length).toContainText('6、7、0、1')
    await length.getByText('看下标回绕图').click()
    await expect(length.getByRole('figure')).toContainText('队长 4')
    await length.scrollIntoViewIfNeeded()
    await page.screenshot({ path: info.outputPath('tail.png') })
    await conflict.getByRole('button', { name: '采用下一写入位' }).click()
    await expect(summary).toContainText('答对 1 · 答错 4')
    await expect(length).toContainText('你的选择 C · 4')
    await expect(length).toContainText('标准答案 B · 3')
    await page.reload()
    await expect(conflict).toContainText('已采用下一写入位')
    await expect(summary).toContainText('答对 1 · 答错 4')
    expect(await page.getByRole('main').evaluate((m) => m.scrollWidth <= m.clientWidth)).toBe(true)
    await page.getByRole('button', { name: '重新作答' }).click()
    await page.getByLabel('批量作答').fill('跳,跳,跳,跳,跳')
    await page.getByRole('button', { name: '确认交卷' }).click()
    await length.getByText(/查看往期作答/).click()
    const previous = length.getByRole('group', { name: '往期作答' }).last()
    await expect(previous).toContainText('rear = 1 的约定待确认')
    await expect(previous).toContainText('你的选择 C · 4')
    await expect(previous).toContainText('标准答案 B · 3')
  } finally {
    const { result } = await (await request.get(url)).json()
    if (result) await request.patch(url, { data: { restart_batch: result.attempts[0].batch_token } })
    await request.patch(url, { data: { study_mode: 'learn_then_test' } })
    for (const document of documents) await request.delete(url + '/documents/' + document)
  }
})

test('withdraw or correct a dispute without replacing the original choice or first grade', async ({
  page,
  request,
}, info) => {
  const [sample] = await (await request.get('/api/spaces')).json()
  const url = '/api/spaces/' + sample.id
  const sheet = page.getByLabel('批量作答')
  const submit = page.getByRole('button', { name: '确认交卷' })
  try {
    await page.goto('/')
    await page.getByRole('button', { name: '直接测' }).click()
    await sheet.fill('B?,跳,跳,跳,跳')
    await submit.press('Enter')
    const summary = page.getByRole('region', { name: '交卷摘要' })
    const first = page.locator('#stack-order')
    await expect(summary).toContainText('答错 1')
    await expect(first).toContainText('你的选择 B')
    await expect(first.getByRole('button', { name: '提出异议' })).toBeVisible()
    await first.getByRole('button', { name: '提出异议' }).press('Enter')
    await expect(first).toContainText('异议处理中')
    await expect(summary).toContainText('答错 0')
    await expect(summary).toContainText('本轮暂无待补项')
    await expect(summary).toContainText('异议待处理 1 题')
    await first.getByRole('button', { name: '撤回异议' }).press('Enter')
    await expect(summary).toContainText('答错 1')
    await first.getByRole('button', { name: '提出异议' }).click()
    await first.getByLabel('更正答案').selectOption('B')
    const correct = first.getByRole('button', { name: '确认更正' })
    await correct.scrollIntoViewIfNeeded()
    await page.screenshot({ path: info.outputPath('confirm-correction.png') })
    await correct.press('Enter')
    await expect(summary).toContainText('答对 1 · 答错 0')
    await expect(first).toContainText('答对但不确定')
    await expect(first).toContainText('交卷时判为答错')
    await expect(first).toContainText('答案更正记录 A → B')
    await page.reload()
    await expect(first).toContainText('你的选择 B')
    await expect(first).toContainText('答案更正记录 A → B')
    await first.scrollIntoViewIfNeeded()
    await page.screenshot({ path: info.outputPath('corrected.png') })
    expect(await page.getByRole('main').evaluate((m) => m.scrollWidth <= m.clientWidth)).toBe(true)
    await page.getByRole('button', { name: '重新作答' }).click()
    await sheet.fill('跳,跳,跳,跳,跳')
    await submit.press('Enter')
    await first.getByText(/查看往期作答/).click()
    const previous = first.getByRole('group', { name: '往期作答' }).last()
    await expect(previous).toContainText('你的选择 B')
    await previous.getByRole('button', { name: '提出异议' }).click()
    await previous.getByLabel('更正答案').selectOption('A')
    await previous.getByRole('button', { name: '确认更正' }).click()
    await expect(previous).toContainText('答案更正记录 A → B → A')

    const state = await (await request.get(url)).json()
    const { attempt } = state.result.previous.at(-1)
    state.result.previous.push({
      attempt: { ...attempt, batch_token: crypto.randomUUID(), topic: '等差数列', correct: true },
      prompt: '等差数列 1、3、5 的公差是多少？',
      options: ['1', '2', '3', '4'],
      feedback: { answer: 'B', correct: true, corrections: [], disputed: false },
    })
    await page.route(url, (route) => route.fulfill({ json: state }), { times: 1 })
    await page.reload()
    await first.getByText(/查看往期作答/).click()
    await expect(first.getByText(/等差数列/)).toHaveCount(0)
    await expect(previous).toContainText('答案更正记录 A → B → A')
  } finally {
    const { result } = await (await request.get(url)).json()
    if (result) await request.patch(url, { data: { restart_batch: result.attempts[0].batch_token } })
    await request.patch(url, { data: { study_mode: 'learn_then_test' } })
  }
})
