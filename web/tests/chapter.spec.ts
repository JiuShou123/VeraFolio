import { expect, test, type Page } from '@playwright/test'
import { chooseStudyMode, openStudyActions, openPane, openRightTab, openScope } from './nav'

test('first visit opens the 408 walkthrough with its full scope visible', async ({ page }) => {
  await page.goto('/')
  const scope = page.getByRole('banner')
  await expect(scope).toContainText('408')
  await expect(scope).toContainText('栈与队列')
  await openStudyActions(page)
  await expect(scope.getByRole('button', { name: '先学后测', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await openScope(page)
  for (const course of ['数据结构', '计算机组成原理', '操作系统', '计算机网络']) {
    await expect(scope).toContainText(course)
  }
  await expect(page.getByRole('heading', { name: '栈与队列的输出顺序' })).toBeVisible()
  await expect(page.getByRole('heading', { name: '章节测验' })).toHaveCount(0)
})

test('step detail expands in place and returns to the exact reading spot', async ({ page }) => {
  await page.goto('/')
  const trigger = page.getByRole('button', { name: '查看推导' })
  const title = page.getByRole('heading', { level: 1 })
  await expect(trigger).toBeVisible()
  await trigger.scrollIntoViewIfNeeded()
  const before = await title.boundingBox()
  await trigger.press('Enter')
  await expect(page.getByText('依次插入 1、2、3 后', { exact: false })).toBeVisible()
  await expect(page.getByRole('article')).toHaveCount(1)
  await expect(page.getByText('(7 + 1) mod 8 = 0', { exact: false })).toHaveCount(0)
  await page.getByRole('button', { name: '收起推导' }).click()
  await expect(trigger).toBeFocused()
  await expect(trigger).toHaveAttribute('aria-expanded', 'false')
  expect((await title.boundingBox())!.y).toBeCloseTo(before!.y, 0)
})

test('citation opens the page with its exact passage marked and restores keyboard focus', async ({
  page,
}) => {
  await page.goto('/')
  const article = page.getByRole('article')
  const trigger = article.getByRole('button', { name: '回到原文' })
  await expect(trigger).toBeVisible()
  await trigger.press('Enter')
  const evidence = article.getByRole('region', { name: '原文出处' })
  await expect(evidence).toContainText('VeraFolio 数据结构讲义 · 第 1 页')
  await expect(evidence).toContainText('线性表可以限制')
  await expect(evidence.locator('mark')).toHaveText(
    '栈只允许在栈顶插入和删除，遵循后进先出。队列在队尾插入、队头删除，遵循先进先出。',
  )
  await evidence.getByRole('button', { name: '收起原文' }).press('Enter')
  await expect(trigger).toBeFocused()
  await expect(evidence).toHaveCount(0)
})

test('circular queue walks 6 to 7 to 0, stops before rear, and changes no study progress', async ({
  page,
}) => {
  await page.goto('/')
  await openRightTab(page, 'AI 解析与图解')
  await page.getByText('循环队列示例').click()
  const diagram = page.getByRole('figure', { name: '循环队列图解' })
  await expect(diagram).toBeVisible()
  await expect(diagram).toContainText('front = 6')
  await expect(diagram).toContainText('rear = 1')
  await expect(diagram.getByRole('listitem')).toHaveCount(8)
  for (let i = 0; i < 8; i++) {
    await expect(diagram.getByRole('listitem').nth(i)).toContainText(String(i))
  }
  await expect(diagram).toContainText('保留')
  const status = diagram.getByRole('status')
  const back = diagram.getByRole('button', { name: '后退一步' })
  const next = diagram.getByRole('button', { name: '前进一步' })
  await expect(status).toContainText('当前下标 6 · 已计数 1 / 3')
  await expect(back).toBeDisabled()
  await next.click()
  await expect(status).toContainText('当前下标 7 · 已计数 2 / 3')
  await next.press('Enter')
  await expect(status).toContainText('当前下标 0 · 已计数 3 / 3')
  await expect(status).toContainText('计数在其前一位停止')
  await expect(next).toBeDisabled()
  await back.click()
  await expect(status).toContainText('当前下标 7 · 已计数 2 / 3')
  await diagram.getByRole('button', { name: '重置' }).click()
  await expect(status).toContainText('当前下标 6 · 已计数 1 / 3')
  await expect(back).toBeDisabled()
  await next.click()
  await page.reload()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('栈与队列的输出顺序')
  await openRightTab(page, 'AI 解析与图解')
  await page.getByText('循环队列示例').click()
  await expect(status).toContainText('当前下标 6 · 已计数 1 / 3')
})

test('read the stack and queue example at a glance without clipping short Chinese text', async ({ page }) => {
  await page.goto('/')
  const comparison = page.getByRole('table', { name: '依次加入 A、B、C' })
  await expect(comparison).toBeVisible()
  await expect(comparison.getByRole('row').nth(1)).toContainText(/栈.*后进先出.*C.*B.*A/)
  await expect(comparison.getByRole('row').nth(2)).toContainText(/队列.*先进先出.*A.*B.*C/)
  expect(await comparison.evaluate((table) => table.scrollWidth <= table.parentElement!.clientWidth)).toBe(
    true,
  )
})

test('responsive panes and inline controls never obscure the chapter or scope', async ({
  page,
}, testInfo) => {
  await page.goto('/')
  const leftPane = page.getByRole('complementary', { name: '资料与目录' })
  const article = page.getByRole('article')
  const rightPane = page.getByRole('complementary', { name: '解析与进度' })
  const diagram = page.getByRole('figure')
  await expect(article.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page.getByRole('banner')).toBeVisible()
  if (page.viewportSize()!.width === 1440) {
    await expect(leftPane).toBeVisible()
    await expect(rightPane).toBeVisible()
    await page.getByText('循环队列示例').click()
    await expect(diagram).toBeVisible()
    const [left, center, right] = await Promise.all(
      [leftPane, article, rightPane].map(async (pane) => (await pane.boundingBox())!),
    )
    expect(left.x + left.width).toBeLessThan(center.x)
    expect(center.x + center.width).toBeLessThan(right.x)
    expect(left.y).toEqual(right.y)
  } else {
    const switcher = page.getByRole('group', { name: '工作区切换' })
    await expect(switcher).toBeVisible()
    const switcherBox = (await switcher.boundingBox())!
    const centerBox = (await article.boundingBox())!
    expect(switcherBox.y + switcherBox.height).toBeLessThanOrEqual(centerBox.y + 1)
    await expect(leftPane).toBeHidden()
    await expect(rightPane).toBeHidden()
    await openPane(page, '资料与目录')
    const leftBox = (await leftPane.boundingBox())!
    expect(switcherBox.y + switcherBox.height).toBeLessThanOrEqual(leftBox.y + 1)
    await expect(article).toBeHidden()
    await expect(rightPane).toBeHidden()
    await openRightTab(page, 'AI 解析与图解')
    await page.getByText('循环队列示例').click()
    await expect(diagram).toBeVisible()
    const rightBox = (await rightPane.boundingBox())!
    expect(switcherBox.y + switcherBox.height).toBeLessThanOrEqual(rightBox.y + 1)
    expect(leftBox.x).toEqual(rightBox.x)
    await expect(leftPane).toBeHidden()
    await expect(article).toBeHidden()
    await openPane(page, '学习主区')
  }
  await expect(article).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('workbench.png') })
  await page.getByRole('button', { name: '回到原文' }).click()
  await checkFlow(page)
  await openRightTab(page, 'AI 解析与图解')
  await diagram.scrollIntoViewIfNeeded()
  await expect(page.getByRole('banner')).toBeInViewport({ ratio: 1 })
})

async function checkFlow(page: Page) {
  await expect(page.locator('dialog[open]')).toHaveCount(0)
  const controls = page.locator('button, select, input, a')
  expect(
    await controls.evaluateAll((elements) =>
      elements
        .filter((element) => {
          for (let node: Element | null = element; node; node = node.parentElement) {
            if (node instanceof HTMLDialogElement && getComputedStyle(node).display === 'none') continue
            if (['fixed', 'sticky', 'absolute'].includes(getComputedStyle(node).position)) return true
          }
          return element.getBoundingClientRect().right > innerWidth
        })
        .map((element) => element.outerHTML),
    ),
  ).toEqual([])
  expect(await page.getByRole('main').evaluate((main) => main.scrollWidth <= main.clientWidth)).toBe(true)
}

test('advance through the chapter and confirm before the first question appears', async ({ page }) => {
  await page.goto('/')
  const heading = page.getByRole('heading', { level: 1 })
  const next = page.getByRole('button', { name: '下一张' })
  const confirm = page.getByRole('button', { name: '学完本章，开始测验' })
  const question = page.getByText('空栈依次压入', { exact: false })
  await expect(next).toBeVisible()
  for (const title of ['循环队列的入队与指针回绕', '跨越下标 0 时的队列长度', '保留一个空位时的判空与判满']) {
    await expect(confirm).toHaveCount(0)
    await next.click()
    await expect(heading).toContainText(title)
    await expect(question).toHaveCount(0)
  }
  await confirm.click()
  await expect(heading).toHaveText('章节测验')
  await expect(question).toBeVisible()
  await checkFlow(page)
  await page.getByRole('radio').last().scrollIntoViewIfNeeded()
  await expect(page.getByRole('banner')).toBeInViewport({ ratio: 1 })
  await page.getByRole('button', { name: '回到讲解' }).click()
  await expect(heading).toContainText('保留一个空位时的判空与判满')
  await expect(page.getByRole('figure')).toHaveCount(0)
  for (const title of ['跨越下标 0 时的队列长度', '循环队列的入队与指针回绕', '栈与队列的输出顺序']) {
    await page.getByRole('button', { name: '上一张' }).click()
    await expect(heading).toContainText(title)
  }
})

test('wide math scrolls in place and long definitions wrap above quiz controls', async ({ page }, info) => {
  const equation = 'S = ' + Array.from({ length: 24 }, (_, i) => '(a' + i + ' + b' + i + ')').join(' × ')
  const definition = 'interdisciplinary'.repeat(9) + ' · 涉及多门学科的，跨学科的'
  await page.route('**/api/spaces/*', async (route) => {
    const response = await route.fetch()
    const space = await response.json()
    if (space.cards.length) {
      space.cards[0].comparison = null
      space.cards[0].formula = equation
    } else if (space.questions.length) {
      space.questions[0].prompt = '请选择对应的英文义项。'.repeat(5)
      space.questions[0].options[0] = definition
    }
    await route.fulfill({ response, json: space })
  })
  await page.goto('/')
  const formula = page.getByRole('region', { name: '公式' })
  await expect(formula).toHaveText(equation)
  await formula.press('ArrowRight')
  await expect.poll(() => formula.evaluate((node) => node.scrollLeft)).toBeGreaterThan(0)
  await checkFlow(page)
  const next = page.getByRole('button', { name: '下一张' })
  const box = (await formula.boundingBox())!
  expect(box.y + box.height).toBeLessThan((await next.boundingBox())!.y)
  await page.screenshot({ path: info.outputPath('wide-formula.png') })
  await chooseStudyMode(page, '直接测')
  const group = page.getByRole('group', { name: /^1\./ })
  const option = group.getByText(definition, { exact: false })
  await option.click()
  await expect(group.getByRole('radio').first()).toBeChecked()
  await expect(group.getByText('已选 A')).toBeVisible()
  await checkFlow(page)
  expect(await option.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true)
  const bounds = (await option.boundingBox())!
  expect(bounds.y + bounds.height).toBeLessThan((await group.getByRole('button').first().boundingBox())!.y)
  await page.screenshot({ path: info.outputPath('long-option.png') })
  await page.getByRole('button', { name: '回到讲解' }).click()
  await openPane(page, '资料与目录')
  await expect(page.getByRole('navigation', { name: '本章目录' })).toBeVisible()
})
