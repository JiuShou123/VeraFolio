import { expect, test } from '@playwright/test'

test('first visit opens the 408 walkthrough with its full scope visible', async ({ page }) => {
  await page.goto('/')
  const scope = page.getByRole('banner')
  await expect(scope).toContainText('408')
  await expect(scope).toContainText('栈与队列')
  await expect(scope).toContainText('先学后测')
  for (const course of ['数据结构', '计算机组成原理', '操作系统', '计算机网络']) {
    await expect(scope).toContainText(course)
  }
  await expect(page.getByRole('heading', { name: '栈和队列，谁先离开？' })).toBeVisible()
  await expect(page.getByRole('heading', { name: '章节测验' })).toHaveCount(0)
})

test('advance through the chapter and confirm before the first question appears', async ({ page }) => {
  await page.goto('/')
  const heading = page.getByRole('heading', { level: 1 })
  const next = page.getByRole('button', { name: '下一张' })
  const confirm = page.getByRole('button', { name: '学完本章，开始测验' })
  const question = page.getByText('空栈依次压入', { exact: false })
  await expect(next).toBeVisible()
  for (const title of ['队尾走到尽头', '跨过下标', '为什么要留']) {
    await expect(confirm).toHaveCount(0)
    await next.click()
    await expect(heading).toContainText(title)
    await expect(question).toHaveCount(0)
  }
  await confirm.click()
  await expect(heading).toHaveText('章节测验')
  await expect(question).toBeVisible()
  await page.getByRole('button', { name: '回到讲解' }).click()
  await expect(heading).toContainText('为什么要留')
  for (const title of ['跨过下标', '队尾走到尽头', '栈和队列']) {
    await page.getByRole('button', { name: '上一张' }).click()
    await expect(heading).toContainText(title)
  }
})

test('direct test starts immediately and keeps the same reading spot on return', async ({ page }) => {
  await page.goto('/')
  const direct = page.getByRole('button', { name: '直接测' })
  await expect(direct).toBeVisible()
  await page.getByRole('button', { name: '下一张' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('队尾走到尽头')
  await direct.press('Enter')
  await expect(page.getByRole('banner')).toContainText('直接测')
  await expect(page.getByRole('heading', { name: '章节测验' })).toBeVisible()
  await page.getByRole('radio').first().press('Space')
  await expect(page.getByRole('radio').first()).toBeChecked()
  await page.getByRole('button', { name: '先学后测' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('队尾走到尽头')
  await page.getByRole('button', { name: '上一张' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('栈和队列')
})

test('each space keeps its scope, reading card and mode after switching or reloading', async ({ page }) => {
  await page.goto('/')
  const create = page.getByRole('button', { name: '新建空间' })
  await expect(create).toBeVisible()
  await page.getByRole('button', { name: '下一张' }).click()
  const title = page.getByRole('heading', { level: 1 })
  await expect(title).toContainText('队尾走到尽头')
  await create.click()
  await page.getByLabel('学科名称').fill('数学一')
  await page.getByLabel('当前章节').fill('极限')
  await page.getByRole('button', { name: '创建并进入' }).click()
  const scope = page.getByRole('banner')
  await expect(scope).toContainText('数学一')
  await expect(scope).not.toContainText('数据结构')
  await expect(title).toHaveText('极限')
  await expect(page.getByText('队尾走到尽头', { exact: false })).toHaveCount(0)
  await page.getByRole('button', { name: '直接测' }).click()
  await expect(page.getByText('本章暂无题目')).toBeVisible()
  await page.reload()
  await expect(scope).toContainText('数学一')
  await expect(scope).toContainText('直接测')
  await page.getByRole('combobox', { name: '切换学习空间' }).selectOption({ label: '408 · 栈与队列' })
  await expect(scope).toContainText('先学后测')
  await expect(title).toContainText('队尾走到尽头')
  await page.getByRole('button', { name: '上一张' }).click()
  await expect(title).toContainText('栈和队列')
})

test('step detail expands in place and returns to the exact reading spot', async ({ page }) => {
  await page.goto('/')
  const trigger = page.getByRole('button', { name: '这一步怎么来的？' })
  const title = page.getByRole('heading', { level: 1 })
  await expect(trigger).toBeVisible()
  await trigger.scrollIntoViewIfNeeded()
  const before = await title.boundingBox()
  await trigger.press('Enter')
  await expect(page.getByText('把 1、2、3 依次叠成一摞', { exact: false })).toBeVisible()
  await expect(page.getByRole('article')).toHaveCount(1)
  await expect(page.getByText('减去一圈', { exact: false })).toHaveCount(0)
  await page.getByRole('button', { name: '收起这一步' }).click()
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
  const evidence = article.getByRole('region', { name: '原文证据' })
  await expect(evidence).toContainText('OpenMind 数据结构讲义 · 第 1 页')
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
  await expect(status).toContainText('停止')
  await expect(next).toBeDisabled()
  await back.click()
  await expect(status).toContainText('当前下标 7 · 已计数 2 / 3')
  await diagram.getByRole('button', { name: '重置' }).click()
  await expect(status).toContainText('当前下标 6 · 已计数 1 / 3')
  await expect(back).toBeDisabled()
  await next.click()
  await page.reload()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('栈和队列')
  await expect(status).toContainText('当前下标 6 · 已计数 1 / 3')
})

test('responsive panes and inline controls never obscure the chapter or scope', async ({
  page,
}, testInfo) => {
  await page.goto('/')
  const settings = page.getByRole('complementary', { name: '学习设置' })
  const article = page.getByRole('article')
  const diagram = page.getByRole('figure')
  await expect(diagram).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('workbench.png') })
  const [left, center, right] = await Promise.all(
    [settings, article, diagram].map(async (pane) => (await pane.boundingBox())!),
  )
  if (page.viewportSize()!.width === 1440) {
    expect(left.x + left.width).toBeLessThan(center.x)
    expect(center.x + center.width).toBeLessThan(right.x)
    expect(left.y).toEqual(right.y)
  } else {
    expect(left.y + left.height).toBeLessThan(center.y)
    expect(center.y + center.height).toBeLessThan(right.y)
    expect(left.x).toEqual(right.x)
  }
  await page.getByRole('button', { name: '回到原文' }).click()
  const controls = page.locator('button, select, input, a')
  const checkFlow = async () => {
    expect(
      await controls.evaluateAll((elements) =>
        elements
          .filter((element) => {
            for (let node: Element | null = element; node; node = node.parentElement) {
              if (['fixed', 'sticky', 'absolute'].includes(getComputedStyle(node).position)) return true
            }
            return element.getBoundingClientRect().right > innerWidth
          })
          .map((element) => element.outerHTML),
      ),
    ).toEqual([])
    expect(await page.getByRole('main').evaluate((main) => main.scrollWidth <= main.clientWidth)).toBe(true)
  }
  await checkFlow()
  await diagram.scrollIntoViewIfNeeded()
  await expect(page.getByRole('banner')).toBeInViewport({ ratio: 1 })
  await page.getByRole('button', { name: '直接测' }).click()
  await expect(page.getByRole('heading', { name: '章节测验' })).toBeVisible()
  await checkFlow()
  await page.getByRole('radio').last().scrollIntoViewIfNeeded()
  await expect(page.getByRole('banner')).toBeInViewport({ ratio: 1 })
  await page.getByRole('button', { name: '回到讲解' }).click()
  await expect(diagram).toBeVisible()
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

test('chapter outline jumps to a named explanation and tracks the saved position', async ({ page }) => {
  await page.goto('/')
  const outline = page.getByRole('navigation', { name: '本章目录' })
  await expect(outline).toBeVisible()
  await outline.getByRole('button', { name: /队列长度/ }).click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('队长怎么算')
  await page.reload()
  await expect(outline.getByRole('button', { name: /队列长度/ })).toHaveAttribute('aria-current', 'step')
  await expect(page.getByRole('heading', { name: '章节测验' })).toHaveCount(0)
  await outline.getByRole('button', { name: /进出顺序/ }).press('Enter')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('栈和队列')
})

test('a missing space link reports the problem before offering an explicit return', async ({ page }) => {
  await page.goto('/?space=99999999-9999-4999-8999-999999999999')
  await expect(page.getByRole('alert')).toContainText('学习空间不存在')
  await expect(page.getByRole('article')).toHaveCount(0)
  await page.getByRole('link', { name: '返回学习空间' }).click()
  await expect(page.getByRole('banner')).toContainText('408')
})

test('assessment keeps an in-flow question index and withholds study aids', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '直接测' }).click()
  const index = page.getByRole('navigation', { name: '测验题号' })
  await expect(index).toBeVisible()
  await expect(page.getByRole('figure')).toHaveCount(0)
  await expect(page.getByRole('button', { name: '回到原文' })).toHaveCount(0)
  const quiz = page.getByRole('article')
  if (page.viewportSize()!.width === 1440) {
    const bounds = (await quiz.boundingBox())!
    expect(bounds.x + bounds.width).toBeLessThan((await index.boundingBox())!.x)
  }
  await index.getByRole('link', { name: '第 5 题' }).press('Enter')
  await expect(page.getByRole('group', { name: /^5\./ })).toBeInViewport()
  await page.getByRole('button', { name: '回到讲解' }).click()
  await expect(page.getByRole('figure')).toBeVisible()
})
