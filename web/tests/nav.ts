import type { Page } from '@playwright/test'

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

export async function openSprint(page: Page) {
  const trigger = page.getByRole('button', { name: '10 分钟冲刺', exact: true })
  if ((await trigger.getAttribute('aria-pressed')) !== 'true') await trigger.click()
}
