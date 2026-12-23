import { expect, test } from '@playwright/test'
import { openRightTab } from './nav'

test('step through a link, sketch a prediction and inspect the mismatch', async ({ page }, info) => {
  await page.goto('/')
  await openRightTab(page, '证据与图示')
  await page.getByText('代码执行轨迹图', { exact: true }).click()
  const frame = page.getByRole('region', { name: '执行快照' })
  const next = frame.getByRole('button', { name: '下一步' })
  await next.press('ArrowRight')
  await expect(frame.locator('[aria-current=step]')).toContainText('tail = Node')
  await frame.getByLabel('预测下一步指针').check()
  await frame.getByLabel('预测指针', {exact: true}).selectOption('n1.next')
  const graph = frame.getByRole('img', { name: '堆节点与指针' })
  const node = graph.locator('[data-node=n1]')
  await node.scrollIntoViewIfNeeded()
  const box = (await node.boundingBox())!
  const pen = { pointerId: 7, pointerType: 'pen', pressure: 0.6,
    clientY: box.y + box.height / 2, clientX: box.x + box.width / 2 }
  await graph.dispatchEvent('pointerdown', { ...pen, clientX: pen.clientX + 50 })
  await graph.dispatchEvent('pointermove', { ...pen, clientX: pen.clientX + 20 })
  await graph.dispatchEvent('pointerup', pen)
  await expect(frame.getByLabel('预测目标')).toHaveValue('n1')
  await next.click()
  await expect(frame.getByText(/预测不符/)).toContainText('n1.next → n2')
  await expect(graph.locator('[data-change=true]')).toHaveCount(1)
  await frame.getByRole('button', { name: '上一步' }).click()
  await frame.getByLabel('预测目标').selectOption('n2')
  await next.click()
  await expect(frame.getByText(/预测正确/)).toBeVisible()
  await frame.screenshot({ path: info.outputPath('trace.png') })
  await frame.getByRole('button', { name: '最后一步' }).click()
  await expect(frame).toContainText('步骤 5/5')
  await frame.getByRole('button', { name: '回到第一步' }).click()
  await expect(frame).toContainText('步骤 1/5')
  expect(await frame.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
})
