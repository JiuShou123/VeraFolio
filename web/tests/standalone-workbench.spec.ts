import { expect, test } from '@playwright/test'

for (const english of [false, true]) {
  test(`VeraFolio keeps the active study controls in reach in ${english ? 'English' : 'Chinese'}`, async ({ page }, info) => {
    await page.goto('/')
    if (english) {
      await page.getByRole('button', { name: '设置', exact: true }).first().click()
      await page.getByLabel('界面语言').selectOption('en-US')
      await page.keyboard.press('Escape')
    }
    const header = page.getByRole('banner')
    const scope = header.getByRole('button', { name: english ? /Scope/ : /当前范围/ })
    await expect(scope).toHaveAccessibleName(/408.*栈与队列.*1\/4/)
    const mobile = info.project.name === 'mobile'
    await expect(page.locator('.om-topbar-left')).toHaveCSS('height', '52px')
    await expect(header).toHaveCSS('height', mobile ? '46px' : '52px')
    await expect(page.getByRole('img', { name: 'VeraFolio', exact: true })).toBeInViewport({ ratio: 1 })
    for (const button of await header.getByRole('button').all()) {
      await expect(button).toBeInViewport({ ratio: 1 })
      const box = (await button.boundingBox())!
      expect(Math.min(box.height, box.width)).toBeGreaterThanOrEqual(44)
    }
    await scope.press('Enter')
    await expect(header.getByRole('list')).toContainText('栈与队列')
    await scope.press('Enter')
    const next = page.getByRole('article').getByRole('button', { name: english ? 'Next' : '下一张', exact: true })
    await expect(next).toBeInViewport({ ratio: 1 })
    await expect(next).toHaveCSS('background-color', 'rgb(29, 78, 216)')
    const progress = page.getByRole('progressbar', { name: english ? 'Reading progress' : '阅读进度' })
    await expect(progress).toHaveAttribute('max', '4')
    await expect(progress).toHaveAttribute('value', '1')
    await next.click()
    await expect(progress).toHaveAttribute('value', '2')
    const source = page.getByRole('article').getByRole('button', { name: english ? 'View source' : '回到原文' })
    await source.scrollIntoViewIfNeeded()
    const before = (await source.boundingBox())!.y
    await source.press('Enter')
    await page.getByRole('button', { name: english ? 'Hide source' : '收起原文' }).click()
    await expect(source).toBeFocused()
    expect((await source.boundingBox())!.y).toBeCloseTo(before, 0)
  })
}
