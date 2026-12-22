import { expect, test, type APIRequestContext } from '@playwright/test'

async function exhausted(request: APIRequestContext, topic: string, sheet: string) {
  const { id } = (await (await request.get('/api/spaces')).json())[0]
  const url = '/api/spaces/' + id
  const study = async (data: object) => (await request.patch(url, { data })).json()
  let state = await study({ study_mode: 'direct_test' })
  if (state.result) state = await study({ restart_batch: state.result.attempts[0].batch_token })
  const data = { ...state.draft, sheet, confirm_submission: true }
  let result = await (await request.post(url + '/submissions', { data })).json()
  for (let i = 0; i < 3 && !result.missing_topics.includes(topic); i++) {
    const { practice } = await study({ practice: topic, round_token: data.batch_token })
    expect(practice.verification_status).toBe('curated')
    result = (await study({ practice_token: practice.batch_token, response: '?' })).result
  }
  return url
}

test('AI practice reference stays separate from grades on the card and in history', async ({
  page, request,
}, info) => {
  const topic = '共享栈'
  const sheet = '跳,跳,跳,?,跳'
  await exhausted(request, topic, sheet)
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await expect(button('AI 变式 · 共享栈')).toBeVisible()
  await button('重新作答').click()
  await page.getByLabel('批量作答').fill(sheet)
  await button('确认交卷').click()
  const summary = page.getByRole('region', { name: '交卷摘要' })
  await expect(summary).toContainText('复测题供给 0/1')
  await expect(button('AI 变式 · 共享栈')).toBeVisible()
  await button('AI 变式 · 共享栈').press('Enter')
  const card = page.getByRole('region', { name: '变式练习' })
  await expect(card).toContainText('AI 生成样例 · 待核验 · 仅供练习')
  await expect(card).not.toContainText('标准答案')
  await card.getByRole('radio', { name: 'C · 4' }).press('Space')
  await expect(card).toContainText('已保存')
  await page.reload()
  await expect(card.getByRole('radio', { name: 'C · 4' })).toBeChecked()
  await button('提交这题').press('Enter')
  await expect(card).toContainText('参考答案 C · 4')
  await page.reload()
  await expect(card).toContainText('参考答案 C · 4')
  await expect(card).not.toContainText(/答对|答错|通过|标准答案|提出异议/)
  await expect(summary).toContainText('复测题供给 0/1')
  await expect(summary).toContainText('独立通过 0/1')
  await button('回到原文').press('Enter')
  await expect(card.locator('mark')).toContainText('两栈顶下标相邻')
  expect(await page.getByRole('main').evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true)
  await page.screenshot({ path: info.outputPath('practice-only.png') })
  await button('回到逐题回顾').click()
  await page.getByText('查看复测记录').click()
  const history = page.getByRole('region', { name: '复测记录' })
  await expect(history).toContainText('AI 生成样例 · 待核验 · 仅供练习')
  await expect(history).toContainText('参考答案 C · 4')
  await expect(history).not.toContainText(/答对|答错|通过|标准答案|提出异议/)
  await button('重新作答').click()
  await page.getByLabel('批量作答').fill('跳,跳,跳,跳,跳')
  await button('确认交卷').click()
  await page.getByText(/查看往期变式/).click()
  const prior = page.getByRole('group', { name: '往期变式' }).filter({ hasText: '待核验 · 仅供练习' })
  await expect(prior).toContainText('参考答案 C · 4')
  await expect(prior).not.toContainText(/答对|答错|通过|标准答案|提出异议/)
  await button('重新作答').click()
  await button('回到讲解').click()
})

test('AI rule verification can earn independent evidence after the verified pool runs out', async ({
  page, request,
}, info) => {
  const topic = '栈的先进后出'
  await exhausted(request, topic, '?,跳,跳,跳,跳')
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await button('重新作答').click()
  await expect(page.getByLabel('批量作答')).toBeVisible()
  await button('练一题看一题').press('Enter')
  await expect(button('AI 变式 · 栈的先进后出')).toBeVisible()
  await button('AI 变式 · 栈的先进后出').press('Enter')
  const card = page.getByRole('region', { name: '变式练习' })
  await expect(card).toContainText('AI 生成样例 · 规则已核验', { timeout: 8000 })
  await expect(card).not.toContainText(/标准答案|历年真题|print\(/)
  await expect(card.locator('legend')).toBeInViewport({ ratio: 1 })
  await card.getByRole('radio', { name: 'B · 8' }).check()
  await expect(card).toContainText('已保存')
  await button('提交这题').press('Enter')
  await expect(card).toContainText('复测通过')
  await expect(card).toContainText('标准答案 B · 8')
  await expect(button('提出异议')).toBeVisible()
  await page.screenshot({ path: info.outputPath('verified.png') })
  await button('直接测').click()
  await page.getByLabel('批量作答').fill('跳,跳,跳,跳,跳')
  await button('确认交卷').click()
  await page.getByText(/查看往期变式/).click()
  const history = page.getByRole('group', { name: '往期变式' }).filter({ hasText: 'AI 生成样例 · 规则已核验' })
  await expect(history).toContainText('标准答案 B · 8')
  await button('重新作答').click()
  await button('回到讲解').click()
})

test('on-demand generation for an exhausted topic preserves standard grades and the missing retest', async ({
  page,
  request,
}) => {
  const topic = '循环队列长度'
  await exhausted(request, topic, '跳,跳,跳,跳,?')
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const summary = page.getByRole('region', { name: '交卷摘要' })
  await expect(summary).toContainText('不会 1 · 跳过 4')
  const create = button('生成新变式 · 循环队列长度')
  await expect(create).toBeVisible()
  await create.press('Enter')
  const preview = page.getByRole('region', { name: '外发预览' })
  await expect(preview).toContainText('生成变式 · 循环队列长度')
  await expect(preview).toContainText('OpenMind 数据结构讲义 · 第 2 页')
  await expect(preview).not.toContainText('跳,跳,跳,跳,?')
  await button('授权并发送').press('Enter')
  const card = page.getByRole('region', { name: '变式练习' })
  await expect(card).toContainText('AI 生成变式 · 待核验 · 仅供练习', { timeout: 9000 })
  await expect(card).not.toContainText(/参考答案|标准答案|print\(/)
  await card.getByRole('radio').first().press('Space')
  await expect(card).toContainText('已保存')
  await button('回到逐题回顾').press('Enter')
  const resume = button('AI 变式 · 循环队列长度')
  await expect(resume).toBeVisible()
  await resume.press('Enter')
  await expect(card.getByRole('radio').first()).toBeChecked()
  await button('提交这题').click()
  await expect(card).toContainText('参考答案 A')
  await expect(summary).toContainText('独立通过 0/1')
  await expect(summary).toContainText('不会 1 · 跳过 4')
  await button('回到逐题回顾').click()
  await expect(page.locator('#queue-length')).toContainText('标准答案 B · 3')
  await button('撤销外发授权').click()
  await expect(page.getByText('本空间尚未授权外发')).toBeVisible()
  await button('重新作答').click()
  await button('回到讲解').click()
})

test('deleted source leaves only the topic in the retest history', async ({ page, request }) => {
  const url = await exhausted(request, '循环队列长度', '跳,跳,跳,跳,?')
  const documents = []
  try {
    for (const text of ['栈与队列\nrear 指向队尾元素。', '栈与队列\nrear 指向下一写入位。']) {
      const response = await request.post(url + '/documents', { data: { name: '教材', text } })
      documents.push(url + '/documents/' + (await response.json()).id)
    }
    await request.patch(url, { data: { active_convention: 'tail' } })
    await page.goto('/')
    await page.getByRole('button', { name: '生成新变式 · 循环队列长度' }).click()
    await page.getByRole('button', { name: '授权并发送' }).click()
    const card = page.getByRole('region', { name: '变式练习' })
    await card.getByRole('radio').first().check()
    await expect(card).toContainText('已保存')
    await card.getByRole('button', { name: '提交这题' }).click()
    await expect(card).toContainText('参考答案 A · rear 指向队尾元素。')
    expect((await request.delete(documents.shift()!)).status()).toBe(204)
    await page.reload()
    await expect(page.getByText('循环队列长度 · 题源已删除', { exact: true })).toBeVisible()
    await expect(page.getByRole('main')).not.toContainText(/undefined|参考答案 A · rear/)
    await page.getByRole('button', { name: '重新作答' }).click()
    await expect(page.getByLabel('批量作答')).toHaveValue('')
  } finally {
    for (const document of documents) await request.delete(document)
    await request.patch(url, { data: { study_mode: 'learn_then_test' } })
  }
})
