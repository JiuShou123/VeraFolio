import { expect, test } from '@playwright/test'

for (const language of ['zh-CN', 'en-US']) {
  const en = language === 'en-US'
  test.describe(language, () => {
    test.beforeEach(async ({ page }) => {
      await page.goto('/')
      if (en) {
        await page.getByRole('button', { name: '设置', exact: true }).first().click()
        await page.getByLabel('界面语言').selectOption(language)
        await page.keyboard.press('Escape')
      }
      await page.getByRole('button', { name: en ? 'Quiz now' : '直接测', exact: true }).click()
    })

    test('starts with a readable question and a compact answer sheet', async ({ page }, info) => {
      const sheet = page.getByRole('navigation', { name: en ? 'Quiz questions' : '测验题号' })
      const links = sheet.getByRole('link')
      await expect(links).toHaveCount(5)
      const first = page.getByRole('group', { name: /^1\./ })
      await expect(first.locator('legend')).toBeInViewport({ ratio: 1 })
      await expect(first.getByRole('radio').nth(1)).toBeInViewport({ ratio: 1 })
      await expect(first.locator('label:has(input[type=radio])').last()).toBeInViewport({ ratio: 1 })
      await expect(sheet.getByRole('button', { name: en ? 'Submit quiz' : '确认交卷' })).toBeInViewport({ ratio: 1 })
      const bounds = await links.evaluateAll(items => items.map(item => item.getBoundingClientRect()))
      expect(bounds[0].top).toBe(bounds[2].top)
      expect(bounds.every(box => box.width >= 44 && box.height >= 44)).toBe(true)
      await page.screenshot({ path: info.outputPath('quiz.png') })
      await first.getByRole('radio').first().check()
      await expect(links.first()).toHaveAccessibleDescription('A')
      await links.last().press('Enter')
      await expect(page.getByRole('group', { name: /^5\./ })).toBeFocused()
    })

    test('the first review link leads to the priority question and a fresh variant', async ({ page }, info) => {
      await page.getByLabel(en ? 'Batch answers' : '批量作答').fill('A,B?,A,跳,D')
      await page.getByRole('button', { name: en ? 'Submit quiz' : '确认交卷' }).click()
      const summary = page.getByRole('region', { name: en ? 'Submission summary' : '交卷摘要' })
      await expect(summary).toBeFocused()
      const next = summary.getByRole('link').first()
      await expect(next).toHaveAccessibleName(en ? /Review Question 3.*循环队列判满/ : /先回顾第 3 题.*循环队列判满/)
      await expect(next).toBeInViewport({ ratio: 1 })
      await page.screenshot({ path: info.outputPath('summary.png') })
      await next.press('Enter')
      const question = page.getByRole('region', { name: /3.*循环队列判满/ })
      await expect(question).toBeFocused()
      await page.keyboard.press('Tab')
      await expect(question.getByRole('button', { name: en ? 'Dispute answer' : '提出异议' })).toBeFocused()
      const review = question.getByRole('button', { name: en ? 'Review · 循环队列判满' : '补弱 · 循环队列判满' })
      await expect(review).toBeInViewport({ ratio: 1 })
      await page.screenshot({ path: info.outputPath('review.png') })
      await review.press('Enter')
      await expect(page.getByRole('region', { name: en ? 'Variant practice' : '变式练习' })).toBeFocused()
    })
  })
}

test('desktop progress jumps to a question without showing study materials', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop')
  await page.goto('/')
  await page.getByRole('button', { name: '直接测', exact: true }).click()
  const progress = page.getByRole('navigation', { name: '作答进度' })
  await expect(progress).toContainText('已填写 0/5')
  await page.getByLabel('批量作答').fill('A,B?,跳,?,Z')
  await expect(progress).toContainText('已填写 4/5')
  await expect(progress).not.toContainText('循环队列')
  const last = progress.getByRole('link').last()
  await expect(last).toContainText('无效')
  await last.press('Enter')
  const question = page.getByRole('group', { name: /^5\./ })
  await expect(question).toBeFocused()
  await question.getByRole('radio').first().check()
  await expect(progress).toContainText('已填写 5/5')
  await expect(page.getByLabel('批量作答')).toHaveValue('A,B?,跳,?,A')
})
