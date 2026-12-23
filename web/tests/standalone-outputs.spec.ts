import { test, expect, type Page } from '@playwright/test'
import { openPane } from './nav'

async function source(page: Page) {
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
  await page.getByLabel('资料正文').fill('定义：速度是位移随时间的变化率。公式 $v=s/t$。2 + 3 = 5。')
  await button('导入文字').click()
  await expect(page.getByText('已导入，请核对学习范围。')).toBeVisible()
  return button
}

test('offline generated practice preserves a scoped draft and never grades unverified answers', async ({ page }) => {
  const button = await source(page)
  await button('按需组卷').click()
  await page.getByLabel('题数', { exact: true }).fill('3')
  await button('生成测验').click()
  await expect(page.getByText('未核验 · 仅供练习')).toHaveCount(3)
  await page.reload()
  await expect(page.getByText('未核验 · 仅供练习')).toHaveCount(3)
  await page.getByLabel('批量作答').fill('√,×,A')
  await button('确认交卷').click()
  await openPane(page, '学习主区')
  await expect(page.getByText('仅供练习，不计分')).toHaveCount(3)
})
