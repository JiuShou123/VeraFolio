import { expect, type Page } from '@playwright/test'

export async function openPane(page: Page, pane: '资料与目录' | '学习主区' | '证据与账本') {
  if (page.viewportSize()!.width < 1100) {
    const btn = page.getByRole('group', { name: '工作区切换' }).getByRole('button', { name: pane })
    if ((await btn.getAttribute('aria-pressed')) !== 'true') await btn.click()
  }
}

export async function openRightTab(page: Page, tab: '证据与图示' | '掌握账本' | '模型与隐私') {
  await openPane(page, '证据与账本')
  const el = page.getByRole('tablist', { name: '右栏功能切换' }).getByRole('tab', { name: tab })
  if ((await el.getAttribute('aria-selected')) !== 'true') await el.click()
}

export async function openScope(page: Page) {
  const trigger = page.getByRole('button', { name: /当前范围/ })
  if ((await trigger.getAttribute('aria-expanded')) !== 'true') await trigger.click()
}

export async function expectSampleScope(page: Page) {
  await openScope(page)
  const units = page.getByRole('list', { name: '学科覆盖范围' })
  await expect(units.getByRole('listitem')).toHaveText([
    /已覆盖\s*数据结构 · 栈与队列/,
    /未覆盖\s*计算机组成原理/,
    /未覆盖\s*操作系统/,
    /未覆盖\s*计算机网络/,
  ])
  const labels = units.getByText(/^(已覆盖|未覆盖)$/)
  await expect(labels).toHaveCount(4)
  for (const label of await labels.all()) {
    await expect(label).toBeVisible()
    expect((await label.boundingBox())!.width).toBeGreaterThan(20)
  }
}

export async function openSprint(page: Page) {
  const trigger = page.getByRole('button', { name: '10 分钟冲刺', exact: true })
  if ((await trigger.getAttribute('aria-pressed')) !== 'true') await trigger.click()
}
