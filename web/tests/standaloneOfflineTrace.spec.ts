import { expect, test } from '@playwright/test'
import { programs } from './tracePrograms'
import { openRightTab } from './nav'

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('banner')).toContainText('408')
  await openRightTab(page, 'AI 解析与图解')
  await page.context().setOffline(true)
  await page.getByText('代码执行轨迹图', { exact: true }).click()
})

test('an edited ExecutionTraceDiagram reports invalid indexes and replays corrected input offline', async ({ page }) => {
  const values = page.getByLabel('整数输入')
  const run = page.getByRole('button', { name: '运行代码' })
  const frame = page.getByRole('region', { name: '执行快照' })
  await expect(page.getByRole('textbox', { name: '源代码', exact: true })).toHaveValue('')
  await expect(values).toHaveValue('')
  await expect(run).toBeDisabled()
  await expect(frame).toHaveCount(0)
  await expect(page.getByLabel('示例程序')).toHaveCount(0)
  await values.fill('17')
  await page.getByRole('textbox', { name: '源代码', exact: true }).fill(
    'head = Node(input[0])\ntail = Node(input[1])\nhead.next = tail\ntail.next = head',
  )
  await run.click()
  await expect(page.getByRole('alert')).toContainText('第 2 行，下标越界')
  await expect(frame).toHaveCount(0)
  await values.fill('17, 42')
  await run.click()
  await expect(frame).toContainText('n1 · 17')
  await expect(frame).not.toContainText('n1.next')
  await page.getByRole('button', { name: '最后一步' }).click()
  await expect(frame).toContainText('n2 · 42')
  await expect(frame).toContainText('n1.next → n2')
  await expect(frame).toContainText('n2.next → n1')
})

test('user-supplied ExecutionTraceDiagram programs reach their final snapshots offline', async ({ page }) => {
  const frame = page.getByRole('region', { name: '执行快照' })
  await page.getByLabel('整数输入').fill('3 5 8')
  for (const [program, ...labels] of [
    ['list', 'n1.next → n2', 'n2.prev → n1', 'n2.next → null'],
    ['ring', 'front = 1', 'rear = 0'],
    ['stack', 'popped = 5', 'top = 0'],
    ['avl', 'root → n2', 'balance=0', 'n2.left → n1', 'n2.right → n3'],
    ['bplus', 'n3.keys', 'n2.next → n3'],
    ['graph', 'n1.edge1 → n3', 'n3.edge0 → n1'],
  ] as const) {
    await page.getByRole('textbox', { name: '源代码', exact: true }).fill(programs[program])
    await expect(frame).toHaveCount(0)
    await page.getByRole('button', { name: '运行代码' }).click()
    await page.getByRole('button', { name: '最后一步' }).click()
    for (const label of labels) await expect(frame).toContainText(label)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width)
  }
})
