import { expect, test } from '@playwright/test'
import { openSprint } from './nav'

test('a failed sprint preview offers a retry without exposing storage diagnostics', async ({ page }) => {
  await page.goto('/')
  await openSprint(page)
  const preview = page.getByRole('button', { name: '还剩 10 分钟' })
  await expect(preview).toBeEnabled()
  await page.evaluate(() => {
    Object.defineProperty(navigator.locks, 'request', {
      configurable: true,
      value: () => Promise.reject(new DOMException('Private lock diagnostic', 'SecurityError')),
    })
  })
  await preview.click()
  const alert = page.getByRole('alert')
  await expect(alert).toHaveText('无法预览冲刺计划，请重试。')
  await page.evaluate(() => Reflect.deleteProperty(navigator.locks, 'request'))
  await preview.click()
  await expect(page.getByRole('region', { name: '冲刺预览' })).toBeVisible()
  await expect(alert).toHaveCount(0)
})
