import { expect, test } from '@playwright/test'
import { openPane, openRightTab } from './nav'

test('standalone T05 regrades the same submission and remembers the chosen convention', async ({ page }) => {
  await page.route('**/api/**', route => route.abort())
  await page.goto('/')
  await expect(page.getByRole('heading', { name: '栈与队列的输出顺序' })).toBeVisible()
  await openPane(page, '资料与目录')
  for (const [name, text] of [
    ['教材', '序言\n\nrear 指向下一空位吗？\nrear 指向队尾元素。'],
    ['笔记', '约定。队尾指针 REAR 指向队尾元素的下一位置。另见例题。'],
  ]) {
    await page.getByRole('button', { name: '粘贴文字' }).click()
    await page.getByLabel('资料名称').fill(name)
    await page.getByLabel('资料正文').fill(text)
    await page.getByRole('button', { name: '导入文字' }).click()
    await expect(page.getByRole('button', { name: new RegExp(name + '.*共') })).toBeVisible()
  }
  await openPane(page, '学习主区')
  const conflict = page.getByRole('region', { name: '教材约定冲突' })
  await expect(conflict.locator('blockquote')).toHaveText(['rear 指向队尾元素。', '队尾指针 REAR 指向队尾元素的下一位置。'])
  await page.getByRole('button', { name: '直接测', exact: true }).click()
  await page.getByLabel('批量作答').fill('A,D,B,C,C')
  await expect(conflict).toHaveCount(0)
  await page.getByRole('button', { name: '确认交卷' }).click()
  const summary = page.getByRole('region', { name: '交卷摘要' })
  await expect(summary).toContainText('暂停计分 3')
  await openPane(page, '学习主区')
  const length = page.locator('#queue-length')
  await expect(length).not.toContainText('标准答案')
  await conflict.getByRole('button', { name: '采用队尾元素' }).press('Enter')
  await expect(length).toContainText('标准答案 C · 4')
  await length.getByText('查看下标回绕图').click()
  await expect(length.getByRole('figure')).toContainText('队长 4')
  await openRightTab(page, '掌握账本')
  await expect(summary).toContainText('答对 5')
  await openPane(page, '学习主区')
  await conflict.getByRole('button', { name: '采用下一写入位' }).click()
  await expect(length).toContainText('标准答案 B · 3')
  await page.reload()
  await openPane(page, '学习主区')
  await expect(conflict).toContainText('已采用下一写入位')
  await expect(length).toContainText('所选答案 C · 4')
  await openRightTab(page, '掌握账本')
  await expect(summary).toContainText('答对 2 · 答错 3')
})
