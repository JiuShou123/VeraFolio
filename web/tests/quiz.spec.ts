import { expect, test, type Locator } from '@playwright/test'
import { openPane, openRightTab } from './nav'

test('a server storage failure keeps the exact local sheet through refresh for one-click retry', async ({
  page,
  browser,
}, info) => {
  await page.goto('/')
  await page.getByRole('button', { name: '直接测' }).click()
  const sheet = page.getByLabel('批量作答')
  const status = page.getByRole('status')
  await page.route('**/draft', (route) => route.fulfill({ status: 503 }))
  const answers = 'Ｂ？，,?,跳,A'
  await sheet.fill(answers)
  await expect(status).toContainText('尚未保存到服务器')
  await expect(status).toContainText('本机')
  await expect(sheet).toHaveValue(answers)
  await page.reload()
  await expect(sheet).toHaveValue(answers)
  await expect(status).toContainText('尚未保存')
  await expect(page.getByRole('region', { name: '交卷摘要' })).toHaveCount(0)
  const retry = page.getByRole('button', { name: '重试保存' })
  await retry.scrollIntoViewIfNeeded()
  await page.screenshot({ path: info.outputPath('retry-draft.png') })
  await page.unroute('**/draft')
  await retry.click()
  await expect(status).toHaveText('已保存')
  const other = await browser.newPage({ viewport: page.viewportSize()! })
  try {
    await other.goto(page.url())
    await expect(other.getByLabel('批量作答')).toHaveValue(answers)
  } finally {
    await other.close()
  }
  await page.getByRole('button', { name: '回到讲解' }).click()
  await openPane(page, '资料与目录')
  await expect(page.getByRole('navigation', { name: '本章目录' })).toBeVisible()
})

test('a late save reply from a previous visit cannot replace newer unsynced answers', async ({
  page,
  request,
}) => {
  const created = await request.post('/api/spaces', { data: { subject: '数学一', chapter: '延迟保存' } })
  const { id } = await created.json()
  let release!: () => void
  const hold = new Promise<void>((resolve) => {
    release = resolve
  })
  try {
    await page.goto('/')
    await page.getByRole('button', { name: '直接测' }).click()
    const input = page.getByRole('textbox', { name: '批量作答' })
    await input.fill('D,C')
    await expect(page.getByRole('status')).toContainText('已保存')
    let saved!: () => void
    const sent = new Promise<void>((resolve) => {
      saved = resolve
    })
    await page.route(
      '**/draft',
      async (route) => {
        const response = await route.fetch()
        saved()
        await hold
        await route.fulfill({ response })
      },
      { times: 1 },
    )
    await input.fill('B,B?,C')
    await sent
    const switcher = page.getByLabel('切换学习空间')
    await switcher.selectOption(id)
    await expect(page.getByRole('banner')).toContainText('延迟保存')
    await switcher.selectOption({ label: '408 · 栈与队列' })
    await expect(input).toHaveValue('B,B?,C')
    await page.route('**/draft', (route) => route.abort('internetdisconnected'))
    await input.fill('C,D,?,跳,A')
    await expect(page.getByRole('status')).toContainText('尚未保存')
    const finished = page.waitForResponse('**/draft')
    release()
    await finished
    await page.reload()
    await expect(input).toHaveValue('C,D,?,跳,A')
    await expect(page.getByRole('status')).toContainText('尚未保存')
    await page.unroute('**/draft')
    await page.getByRole('button', { name: '重试保存' }).click()
    await expect(page.getByRole('status')).toContainText('已保存')
    await page.getByRole('button', { name: '回到讲解' }).click()
    await openPane(page, '资料与目录')
    await expect(page.getByRole('navigation', { name: '本章目录' })).toBeVisible()
  } finally {
    release()
    await request.delete('/api/spaces/' + id)
  }
})

for (const explicit of [true, false]) {
  test(`remote deletion clears the ${explicit ? 'linked' : 'default'} quiz before an offline refresh`, async ({
    page,
    request,
  }) => {
    const [sample] = await (await request.get('/api/spaces')).json()
    await page.goto(explicit ? '/?space=' + sample.id : '/')
    await page.getByRole('button', { name: '直接测' }).click()
    const input = page.getByRole('textbox', { name: '批量作答' })
    await input.fill('A,B?,C')
    await expect(page.getByRole('status')).toContainText('已保存')
    await page.route('**/api/spaces', (route) => route.fulfill({ json: [] }), { times: 1 })
    await page.reload()
    if (explicit) await expect(page.getByRole('alert')).toContainText('学习空间不存在')
    else await expect(page.getByRole('heading', { name: '新建学习空间' })).toBeVisible()
    await page.route('**/api/**', (route) => route.abort('internetdisconnected'))
    await page.reload()
    await expect(page.getByRole('alert')).toContainText('无法打开学习空间')
    await expect(input).toHaveCount(0)
    await page.unroute('**/api/**')
    await page.reload()
    await page.getByRole('button', { name: '回到讲解' }).click()
    await openPane(page, '资料与目录')
    await expect(page.getByRole('navigation', { name: '本章目录' })).toBeVisible()
  })
}

test('switching spaces restores the last saved selections including revisions from another device', async ({
  page,
  request,
  browser,
}) => {
  await page.goto('/')
  await page.getByRole('button', { name: '直接测' }).click()
  const input = page.getByRole('textbox', { name: '批量作答' })
  await input.fill('A,B?,C')
  await expect(page.getByRole('status')).toContainText('已保存')
  await page.getByRole('button', { name: '新建空间' }).click()
  await page.getByLabel('学科名称').fill('数学一')
  await page.getByLabel('当前章节').fill('草稿隔离')
  await page.getByRole('button', { name: '创建并进入' }).click()
  await expect(page.getByRole('banner')).toContainText('草稿隔离')
  const other = new URL(page.url()).searchParams.get('space')
  try {
    await expect(input).toHaveCount(0)
    await page.getByLabel('切换学习空间').selectOption({ label: '408 · 栈与队列' })
    await expect(input).toHaveValue('A,B?,C')
    await expect(page.locator('input[type=radio]:checked')).toHaveCount(3)
    await expect(page.getByRole('status')).toContainText('已保存')
    const sample = page.url()
    await page.getByLabel('切换学习空间').selectOption(other!)
    await expect(page.getByRole('banner')).toContainText('草稿隔离')
    const device = await browser.newPage({ viewport: page.viewportSize()! })
    try {
      await device.goto(sample)
      await device.getByRole('textbox', { name: '批量作答' }).fill('D,?,A')
      await expect(device.getByRole('status')).toContainText('已保存')
    } finally {
      await device.close()
    }
    await page.getByLabel('切换学习空间').selectOption({ label: '408 · 栈与队列' })
    await expect(input).toHaveValue('D,?,A')
    await expect(page.getByRole('status')).toContainText('已保存')
    await page.route('**/api/**', (route) => route.abort('internetdisconnected'))
    await page.reload()
    await expect(input).toHaveValue('D,?,A')
    await expect(page.getByText('交卷摘要')).toHaveCount(0)
    await page.unroute('**/api/**')
    await page.reload()
    await page.getByRole('button', { name: '回到讲解' }).click()
    await openPane(page, '资料与目录')
    await expect(page.getByRole('navigation', { name: '本章目录' })).toBeVisible()
  } finally {
    await request.delete('/api/spaces/' + other)
  }
})

test('an older offline draft cannot overwrite another device without an explicit choice', async ({
  page,
  browser,
}) => {
  await page.goto('/')
  await page.getByRole('button', { name: '直接测' }).click()
  const input = page.getByRole('textbox', { name: '批量作答' })
  await input.fill('B,A')
  await expect(page.getByRole('status')).toContainText('已保存')
  await page.route('**/draft', (route) => route.abort('internetdisconnected'))
  await input.fill('D,B,C,跳,D')
  await expect(page.getByRole('status')).toContainText('尚未保存')
  const other = await browser.newPage({ viewport: page.viewportSize()! })
  try {
    await other.goto(page.url())
    await other.getByRole('textbox', { name: '批量作答' }).fill('A,?,跳,?,C')
    await expect(other.getByRole('status')).toContainText('已保存')
    await page.unroute('**/draft')
    await page.reload()
    await expect(input).toHaveValue('D,B,C,跳,D')
    await expect(page.getByRole('alert')).toContainText('A,?,跳,?,C')
    await expect(page.getByRole('button', { name: '确认交卷' })).toBeDisabled()
    await page.getByRole('button', { name: '采用已同步答案' }).click()
    await expect(input).toHaveValue('A,?,跳,?,C')
    await expect(page.getByRole('status')).toContainText('已保存')
  } finally {
    await other.close()
  }
  await page.getByRole('button', { name: '回到讲解' }).click()
  await openPane(page, '资料与目录')
  await expect(page.getByRole('navigation', { name: '本章目录' })).toBeVisible()
})

test('denied storage explains the failure, preserves edits and allows an explicit save retry', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const original = indexedDB.open.bind(indexedDB)
    let blocked = true
    Object.defineProperty(indexedDB, 'open', {
      value: (...args: Parameters<typeof indexedDB.open>) => {
        if (blocked) throw new DOMException('Storage disabled', 'SecurityError')
        return original(...args)
      },
    })
    window.addEventListener('online', () => {
      blocked = false
    })
  })
  await page.goto('/')
  await expect(page.getByRole('alert')).toContainText('无法读取本机连接设置')
  await page.getByRole('button', { name: '使用本站地址' }).click()
  await page.getByRole('button', { name: '检查并连接' }).click()
  await page.getByRole('button', { name: '直接测' }).click()
  const input = page.getByRole('textbox', { name: '批量作答' })
  await input.fill('C,D,D')
  await expect(page.getByRole('status')).toContainText('尚未保存')
  await expect(page.getByRole('status')).toContainText('本机')
  await expect(input).toHaveValue('C,D,D')
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  await page.getByRole('button', { name: '重试保存' }).click()
  await expect(page.getByRole('status')).toContainText('已保存')
  await page.getByRole('button', { name: '回到讲解' }).click()
  await openPane(page, '资料与目录')
  await expect(page.getByRole('navigation', { name: '本章目录' })).toBeVisible()
})

test('a deleted quiz cannot reappear from a local draft on an offline refresh', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '直接测' }).click()
  await page.getByRole('textbox', { name: '批量作答' }).fill('C,跳,A')
  await expect(page.getByRole('status')).toContainText('已保存')
  await openPane(page, '资料与目录')
  await page.getByRole('button', { name: '删除空间', exact: true }).click()
  await page.route('**/api/**', async (route) => {
    if (route.request().method() === 'DELETE') return route.fulfill({ status: 204 })
    await route.abort('internetdisconnected')
  })
  await page.getByRole('button', { name: '永久删除空间' }).click()
  await expect(page.getByRole('alert')).toContainText('无法打开学习空间')
  await expect(page.getByRole('textbox', { name: '批量作答' })).toHaveCount(0)
  await page.unroute('**/api/**')
  await page.reload()
  await page.getByRole('button', { name: '回到讲解' }).click()
  await openPane(page, '资料与目录')
  await expect(page.getByRole('navigation', { name: '本章目录' })).toBeVisible()
})

test('assessment bundle withholds the worked queue example on direct reload', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '直接测' }).click()
  await expect(page.getByRole('heading', { name: '章节测验' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: '章节测验' })).toBeVisible()
  const scripts = await page
    .locator('script[src]')
    .evaluateAll((nodes) => nodes.map((n) => (n as HTMLScriptElement).src))
  expect(scripts.length).toBeGreaterThan(0)
  const payload = (
    await Promise.all(scripts.map(async (src) => (await page.request.get(src)).text()))
  ).join('')
  expect(
    payload.match(/下一格是 rear，在这里停止|占用的位置是 6、7、0|有效下标依次是 6、7、0/)?.[0],
  ).toBeUndefined()
  await page.getByRole('button', { name: '回到讲解' }).click()
  await openPane(page, '资料与目录')
  await expect(page.getByRole('navigation', { name: '本章目录' })).toBeVisible()
})

test('50 local selections give visible feedback and an in-flow route back to the sheet', async ({
  page,
}, info) => {
  await page.goto('/')
  await page.getByRole('button', { name: '直接测' }).click()
  const preview = page.getByRole('navigation', { name: '测验题号' })
  const last = page.getByRole('group', { name: /^5\./ })
  await expect(last).toBeVisible()
  await last.scrollIntoViewIfNeeded()
  const times = []
  for (let i = 0; i < 50; i++) {
    const radio = last.getByRole('radio').nth(i % 2)
    const start = await page.evaluate(() => performance.now())
    await radio.check()
    await expect(preview.getByRole('link').last()).toHaveText(i % 2 ? '5B' : '5A')
    const end = await page.evaluate(
      () => new Promise<number>((resolve) => requestAnimationFrame(() => resolve(performance.now()))),
    )
    times.push(end - start)
  }
  console.log(
    `${info.project.name} · ${times.filter((t) => t < 200).length}/50 under 200ms · max ${Math.max(...times).toFixed(1)}ms`,
  )
  expect(times.filter((t) => t < 200).length).toBeGreaterThanOrEqual(48)
  await expect(page.getByRole('status')).toContainText('已保存')
  const back = page.getByRole('link', { name: '回到答题卡' })
  await expect(back).toBeVisible()
  await back.press('Enter')
  await expect(preview).toBeInViewport()
  await page.getByRole('button', { name: '回到讲解' }).click()
  await openPane(page, '资料与目录')
  await expect(page.getByRole('navigation', { name: '本章目录' })).toBeVisible()
})

test('compact sheet previews positional blanks and blocks malformed or excess entries', async ({
  page,
}) => {
  await page.goto('/')
  await page.getByRole('button', { name: '直接测' }).click()
  const input = page.getByRole('textbox', { name: '批量作答' })
  await expect(input).toBeVisible()
  await input.fill('A,,?,跳,D')
  const preview = page.getByRole('navigation', { name: '测验题号' })
  await expect(preview.getByRole('link')).toHaveText(['1A', '2未答', '3不会', '4跳过', '5D'])
  const submit = page.getByRole('button', { name: '确认交卷' })
  await expect(submit).toBeDisabled()
  await page.getByRole('checkbox', { name: '确认留空' }).check()
  await expect(submit).toBeEnabled()
  await input.fill('A,B?,?,跳,D,')
  const error = preview.getByRole('alert')
  await expect(error).toContainText('第 6 项超出题数')
  await expect(error).toHaveCSS('color', 'rgb(185, 28, 28)')
  await expect(submit).toBeDisabled()
  await input.fill('A,√,?,跳,D')
  await expect(error).toContainText('第 2 项无法识别')
  await expect(submit).toBeDisabled()
  await input.fill('Ａ，Ｂ？\n？，跳,D')
  await expect(preview.getByRole('link').nth(1)).toHaveText('2B 不确定')
  await expect(page.getByRole('group', { name: /^2\./ }).getByRole('radio').nth(1)).toBeChecked()
  await expect(submit).toBeEnabled()
  await expect(page.getByText(/标准答案|解析|提示|6、7、0/)).toHaveCount(0)
  await page.getByRole('button', { name: '回到讲解' }).click()
  await openPane(page, '资料与目录')
  await expect(page.getByRole('navigation', { name: '本章目录' })).toBeVisible()
})

test('button picks keep blank positions and support uncertainty, editing and undo', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '直接测' }).click()
  const sheet = page.getByRole('textbox', { name: '批量作答' })
  await sheet.fill('')
  const second = page.getByRole('group', { name: /^2\./ })
  const unsure = second.getByRole('button', { name: '不确定' })
  await expect(unsure).toBeDisabled()
  await second.getByRole('radio').nth(1).press('Space')
  await unsure.press('Enter')
  await expect(sheet).toHaveValue(',B?')
  await second.getByRole('button', { name: '不会' }).click()
  await expect(sheet).toHaveValue(',?')
  await second.getByRole('button', { name: '跳过' }).click()
  await expect(sheet).toHaveValue(',跳')
  await second.getByRole('button', { name: '稍后' }).click()
  await expect(sheet).toHaveValue(',')
  await page.getByRole('button', { name: '撤销' }).click()
  await expect(sheet).toHaveValue(',跳')
  await page.getByRole('button', { name: '回到讲解' }).click()
  await openPane(page, '资料与目录')
  await expect(page.getByRole('navigation', { name: '本章目录' })).toBeVisible()
})

test('saved draft restores the identical prompts, options and partial picks in a fresh browser', async ({
  page,
  browser,
}) => {
  await page.goto('/')
  await page.getByRole('button', { name: '直接测' }).click()
  const input = page.getByRole('textbox', { name: '批量作答' })
  await input.fill('A，B?\nC')
  await expect(page.getByRole('status')).toContainText('已保存')
  const prompts = await page.locator('legend').allTextContents()
  const options = await page.locator('fieldset label').allTextContents()
  const other = await browser.newPage({ viewport: page.viewportSize()! })
  try {
    await other.goto(page.url())
    await expect(other.getByRole('textbox', { name: '批量作答' })).toHaveValue('A，B?\nC')
    await expect(other.locator('legend')).toHaveText(prompts)
    await expect(other.locator('fieldset label')).toHaveText(options)
    await expect(other.locator('input[type=radio]:checked')).toHaveCount(3)
    await expect(other.getByText('交卷摘要')).toHaveCount(0)
  } finally {
    await other.close()
  }
  await page.getByRole('button', { name: '回到讲解' }).click()
  await openPane(page, '资料与目录')
  await expect(page.getByRole('navigation', { name: '本章目录' })).toBeVisible()
})

test('unsynced edits survive reload locally, stay ungraded and can be retried', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '直接测' }).click()
  const input = page.getByRole('textbox', { name: '批量作答' })
  await page.route('**/draft', (route) => route.abort('internetdisconnected'))
  await input.fill('D,,A？，跳')
  await expect(page.getByRole('status')).toContainText('尚未保存')
  const options = await page.locator('fieldset label').allTextContents()
  await page.reload()
  await expect(input).toHaveValue('D,,A？，跳')
  await expect(page.locator('fieldset label')).toHaveText(options)
  await expect(page.getByRole('status')).toContainText('尚未保存')
  await expect(page.getByText('交卷摘要')).toHaveCount(0)
  await page.unroute('**/draft')
  await page.getByRole('button', { name: '重试保存' }).click()
  await expect(page.getByRole('status')).toContainText('已保存')
  await page.getByRole('button', { name: '回到讲解' }).click()
  await openPane(page, '资料与目录')
  await expect(page.getByRole('navigation', { name: '本章目录' })).toBeVisible()
})

test('unreachable backend keeps the last local quiz usable across refresh', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '直接测' }).click()
  const input = page.getByRole('textbox', { name: '批量作答' })
  await input.fill('A,B?,C')
  await expect(page.getByRole('status')).toContainText('已保存')
  const options = await page.locator('fieldset label').allTextContents()
  await page.route('**/api/**', (route) => route.abort('internetdisconnected'))
  await page.reload()
  await expect(input).toHaveValue('A,B?,C')
  await expect(page.locator('fieldset label')).toHaveText(options)
  await expect(page.getByRole('alert').filter({ hasText: /离线/ })).toBeVisible()
  await input.fill('A,B?,C,跳')
  await expect(page.getByRole('status')).toContainText('尚未保存')
  await page.unroute('**/api/**')
  await page.reload()
  await expect(input).toHaveValue('A,B?,C,跳')
  await page.getByRole('button', { name: '重试保存' }).click()
  await expect(page.getByRole('status')).toContainText('已保存')
  await page.getByRole('button', { name: '回到讲解' }).click()
  await openPane(page, '资料与目录')
  await expect(page.getByRole('navigation', { name: '本章目录' })).toBeVisible()
})

test('lost confirmation receipt can be retried without duplicating the five graded attempts', async ({
  page,
}, info) => {
  await page.goto('/')
  await page.getByRole('button', { name: '直接测' }).click()
  const input = page.getByRole('textbox', { name: '批量作答' })
  await input.fill('A,,?,跳,D')
  const second = page.getByRole('group', { name: /^2\./ })
  await second.getByRole('radio').nth(1).press('Space')
  await second.getByRole('button', { name: '不确定' }).press('Enter')
  await expect(input).toHaveValue('A,B?,?,跳,D')
  await expect(page.getByRole('status')).toContainText('已保存')
  const submit = page.getByRole('button', { name: '确认交卷' })
  await submit.scrollIntoViewIfNeeded()
  await page.screenshot({ path: info.outputPath('sheet.png') })
  await page.route(
    '**/submissions',
    async (route) => {
      const result = await route.fetch()
      expect(result.ok()).toBeTruthy()
      await route.abort('internetdisconnected')
    },
    { times: 1 },
  )
  await submit.press('Enter')
  await expect(page.getByRole('alert')).toContainText('未收到交卷结果')
  await expect(input).toHaveValue('A,B?,?,跳,D')
  await submit.press('Enter')
  const summary = page.getByRole('region', { name: '交卷摘要' })
  await expect(summary).toContainText('共 5 题，有效选项 3 题')
  await expect(summary).toContainText(/答对 2.*答错 1.*不会 1.*跳过 1/)
  await expect(summary).toContainText('独立通过 0/3')
  await expect(summary).toContainText('未开始 3')
  await expect(summary.getByRole('link')).toHaveText([
    /第 3 题.*循环队列判满.*待补/,
    /第 5 题.*循环队列长度.*待补/,
    /第 2 题.*循环队列判空.*待独立验证/,
  ])
  await openPane(page, '学习主区')
  const review = page.getByRole('article')
  await expect(review).toContainText(/栈的先进后出.*独立正确 1 次/)
  await expect(review).toContainText('答对但不确定')
  await expect(review).toContainText(/共享栈.*未验证/)
  await expect(review).toContainText('标准答案 B · 3')
  await expect(review).toContainText('(1 − 6 + 8) mod 8 = 3')
  await page.screenshot({ path: info.outputPath('summary.png') })
  await page.reload()
  await openRightTab(page, '掌握账本')
  await expect(summary).toContainText('独立通过 0/3')
  await expect(input).toHaveCount(0)
  await page.getByRole('button', { name: '重新作答' }).click()
  await expect(input).toHaveValue('')
  await expect(summary).toHaveCount(0)
  await input.fill('A,B,D,C,B')
  await submit.click()
  await expect(summary).toContainText('独立通过 0/5')
  await expect(summary.getByRole('link')).toHaveCount(5)
  await page.getByRole('button', { name: '重新作答' }).click()
  await expect(input).toHaveValue('')
  await page.getByRole('button', { name: '回到讲解' }).click()
  await openPane(page, '资料与目录')
  await expect(page.getByRole('navigation', { name: '本章目录' })).toBeVisible()
})

test('confirmed blanks have no retest denominator and can inspect the source and diagram after grading', async ({
  page,
}) => {
  await page.goto('/')
  await page.getByRole('button', { name: '直接测' }).click()
  await page.getByRole('textbox', { name: '批量作答' }).fill('稍后,,跳,跳,')
  await page.getByRole('checkbox', { name: '确认留空' }).check()
  await page.getByRole('button', { name: '确认交卷' }).click()
  const summary = page.getByRole('region', { name: '交卷摘要' })
  await expect(summary).toContainText('未答 3')
  await expect(summary).toContainText('不适用')
  await openPane(page, '学习主区')
  const last = page.getByRole('button', { name: '回到原文' }).last()
  await expect(last).toBeVisible()
  await last.press('Enter')
  await expect(page.getByRole('region', { name: '原文证据' })).toContainText('第 2 页')
  await page.getByRole('button', { name: '收起原文' }).press('Enter')
  await expect(last).toBeFocused()
  await page.getByText('看下标回绕图').click()
  await expect(page.getByRole('figure')).toContainText('6 → 7 → 0')
  await openRightTab(page, '掌握账本')
  await page.getByRole('button', { name: '重新作答' }).click()
  await expect(page.getByRole('textbox', { name: '批量作答' })).toHaveValue('')
  await page.getByRole('button', { name: '回到讲解' }).click()
  await openPane(page, '资料与目录')
  await expect(page.getByRole('navigation', { name: '本章目录' })).toBeVisible()
})

test('T02 · a question stays with its item until the chapter review without revealing a hint', async ({
  page,
}) => {
  await page.goto('/')
  await page.getByRole('button', { name: '直接测' }).click()
  const input = page.getByLabel('批量作答')
  const item = page.getByRole('group', { name: /^5\./ })
  const doubt = '为什么 rear 会回绕？'
  await input.fill('跳,跳,跳,跳,?')
  await item.getByRole('button', { name: '标记疑问' }).press('Enter')
  const note = item.getByRole('textbox', { name: '我的疑问' })
  await expect(note).toBeFocused()
  await note.fill(doubt)
  await item.getByRole('button', { name: '留到交卷后' }).press('Enter')
  await expect(item).toContainText('已记录')
  await page.reload()
  await expect(item).toContainText(doubt)
  await expect(input).toHaveValue('跳,跳,跳,跳,?')
  await expect(page.getByRole('region', { name: 'AI 辅导' })).toHaveCount(0)
  await expect(page.getByText(/标准答案|解析|提示|6、7、0/)).toHaveCount(0)
  await page.getByRole('button', { name: '回到讲解' }).click()
  await expect(page.getByRole('article')).toContainText('统测尚未交卷')
  await expect(page.getByRole('figure')).toHaveCount(0)
  await expect(page.getByRole('button', { name: '回到原文' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: '这一步怎么来的？' })).toHaveCount(0)
  await page.getByRole('button', { name: '继续本章测验' }).click()
  await page.getByRole('button', { name: '确认交卷' }).press('Enter')
  await expect(page.getByRole('region', { name: '交卷摘要' })).toBeVisible()
  await openPane(page, '学习主区')
  const review = page.locator('#queue-length')
  await expect(review).toContainText('交卷前的疑问')
  await expect(review).toContainText(doubt)
  await expect(review).toContainText('标准答案 B · 3')
  await expect(review).toContainText('(1 − 6 + 8) mod 8 = 3')
  const ask = review.getByRole('button', { name: '预览这条追问' })
  await expect(ask).toBeVisible()
  await ask.press('Enter')
  const preview = review.getByRole('region', { name: '外发预览' })
  await expect(preview).toContainText(doubt)
  await expect(preview).toContainText('OpenMind 数据结构讲义 · 第 2 页')
  await expect(preview).not.toContainText('跳,跳,跳,跳,?')
  await preview.getByRole('button', { name: '取消外发' }).press('Enter')
  await expect(ask).toBeFocused()
  await openPane(page, '资料与目录')
  const materials = page.getByRole('region', { name: '学习资料' })
  await materials.getByRole('button', { name: '粘贴文字' }).click()
  await materials.getByLabel('资料名称').fill('回绕笔记')
  await materials.getByLabel('资料正文').fill('栈与队列\nrear 回绕的第一条笔记。\n\nrear 回绕的第二条笔记。')
  await materials.getByRole('button', { name: '导入文字' }).click()
  await expect(materials).toContainText('已导入')
  for (const passage of ['第一条笔记', '第二条笔记']) {
    await openPane(page, '学习主区')
    await ask.click()
    await expect(preview).toContainText(passage)
    await expect(preview.getByRole('button', { name: '授权并发送' })).toBeVisible()
    await openRightTab(page, '模型与隐私')
    const pending = page.getByRole('region', { name: '待外发片段' })
    await expect(pending).toContainText(passage)
    await openPane(page, '资料与目录')
    if (passage === '第一条笔记') {
      await materials.getByLabel('排除第 1 页').check()
      await materials.getByRole('button', { name: '保存范围' }).click()
      await expect(materials).toContainText('已排除第 1 页')
    } else {
      await materials.getByRole('button', { name: '删除资料', exact: true }).click()
      await materials.getByRole('button', { name: '永久删除资料' }).click()
      await expect(materials).toContainText('已删除资料')
    }
    await openRightTab(page, '模型与隐私')
    await expect(pending).toHaveCount(0)
    await openPane(page, '学习主区')
    await expect(ask).toBeVisible()
    await expect(preview).toHaveCount(0)
    await expect(page.locator('blockquote').filter({ hasText: passage })).toHaveCount(0)
    await expect(page.getByRole('button', { name: '授权并发送' })).toHaveCount(0)
  }
  await openRightTab(page, '掌握账本')
  await expect(page.getByRole('region', { name: '交卷摘要' })).toContainText('共 5 题')
  await page.getByRole('button', { name: '重新作答' }).click()
  await expect(input).toHaveValue('')
  await expect(item).not.toContainText(doubt)
  await page.getByRole('button', { name: '回到讲解' }).click()
  await openPane(page, '资料与目录')
  await expect(page.getByRole('navigation', { name: '本章目录' })).toBeVisible()
})

test('T02 · only the confirmed item uses aided practice and the rest of the sheet stays intact', async ({
  page,
}, info) => {
  await page.goto('/')
  await page.getByRole('button', { name: '直接测' }).press('Enter')
  const sheet = page.getByLabel('批量作答')
  const item = page.getByRole('group', { name: /^2\./ })
  await sheet.fill('跳,B,跳,跳,跳')
  await expect(page.getByRole('status')).toContainText('已保存')
  const help = item.getByRole('button', { name: '立即求助' })
  await help.press('Enter')
  await expect(item).toContainText('本题不计独立正确')
  await expect(page.getByText(/标准答案|解析|提示/)).toHaveCount(0)
  await item.getByRole('button', { name: '继续独立作答' }).press('Enter')
  await expect(help).toBeFocused()
  await help.press('Enter')
  await item.getByRole('button', { name: '确认转为辅助练习' }).press('Enter')
  await expect(item).toContainText('已转为辅助练习')
  await expect(item).toContainText('标准答案 B')
  const aid = item.getByRole('region', { name: '本题辅助解析' })
  await expect(aid).toBeFocused()
  await expect(aid).toHaveAttribute('aria-live', 'polite')
  await page.screenshot({ path: info.outputPath('aided-focus.png') })
  await page.keyboard.press('Tab')
  await expect(page.getByRole('group', { name: /^3\./ }).getByRole('radio').first()).toBeFocused()
  await page.reload()
  await expect(item).toContainText('没有等待出队的元素')
  await expect(aid).not.toBeFocused()
  await expect(page.getByText(/标准答案/)).toHaveCount(1)
  await expect(sheet).toHaveValue('跳,B,跳,跳,跳')
  await item.scrollIntoViewIfNeeded()
  expect(await page.getByRole('main').evaluate((main) => main.scrollWidth <= main.clientWidth)).toBe(true)
  await page.screenshot({ path: info.outputPath('aided-item.png') })
  await page.getByRole('button', { name: '确认交卷' }).press('Enter')
  await expect(page.getByRole('region', { name: '交卷摘要' })).toBeVisible()
  await openPane(page, '学习主区')
  await expect(page.locator('#queue-empty')).toContainText('已看解析')
  await expect(page.locator('#queue-empty')).toContainText('待独立验证')
  await openRightTab(page, '掌握账本')
  await page.getByRole('button', { name: '重新作答' }).click()
  await expect(sheet).toHaveValue('')
  await expect(page.getByText(/标准答案/)).toHaveCount(0)
  await page.getByRole('button', { name: '回到讲解' }).click()
  await openPane(page, '资料与目录')
  await expect(page.getByRole('navigation', { name: '本章目录' })).toBeVisible()
})

test('keyboard only · choose, mark confidence, confirm blanks and submit with text feedback', async ({
  page,
}, info) => {
  const press = (key: string) => page.keyboard.press(key)
  async function tabTo(target: Locator, key = 'Tab') {
    await expect(target).toBeVisible()
    for (let i = 0; i < 40; i++) {
      if (await target.evaluate((node) => node === document.activeElement)) return
      await press(key)
    }
    await expect(target).toBeFocused()
  }
  await page.goto('/')
  await tabTo(page.getByRole('button', { name: '直接测' }))
  await press('Enter')
  const input = page.getByLabel('批量作答')
  await tabTo(input)
  await press('Control+A')
  await press('Backspace')
  const first = page.getByRole('link', { name: '第 1 题' })
  await tabTo(first)
  await press('Enter')
  await press('Tab')
  const group = page.getByRole('group', { name: /^1\./ })
  await expect(group.getByRole('radio').first()).toBeFocused()
  await press('Space')
  await press('ArrowRight')
  await expect(group.getByRole('radio').nth(1)).toBeChecked()
  await press('Tab')
  const unsure = group.getByRole('button', { name: '不确定' })
  await expect(unsure).toBeFocused()
  await press('Enter')
  await expect(unsure).toHaveAttribute('aria-pressed', 'true')
  await expect(group.getByText('已选 B 不确定')).toBeVisible()
  await expect(first).toContainText('B 不确定')
  await page.screenshot({ path: info.outputPath('keyboard-selection.png') })
  await tabTo(page.getByLabel('确认留空'), 'Shift+Tab')
  await press('Space')
  await press('Tab')
  await expect(page.getByRole('button', { name: '确认交卷' })).toBeFocused()
  await press('Enter')
  const summary = page.getByRole('region', { name: '交卷摘要' })
  await expect(summary).toBeFocused()
  await expect(summary).toContainText('有效选项 1 题')
  await expect(summary).toContainText('未答 4')
  await page.getByRole('button', { name: '重新作答' }).click()
  await expect(input).toHaveValue('')
  await page.getByRole('button', { name: '回到讲解' }).click()
  await openPane(page, '资料与目录')
  await expect(page.getByRole('navigation', { name: '本章目录' })).toBeVisible()
})
