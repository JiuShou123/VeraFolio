import { mkdirSync } from 'node:fs'
import path from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { openPane } from './nav'

const HANDOFF_VIEWPORTS = [
  { name: 'mobile-compact', width: 360, height: 800 },
  { name: 'mobile-standard', width: 390, height: 844 },
  { name: 'mobile-large', width: 430, height: 932 },
  { name: 'foldable-small-tablet', width: 600, height: 960 },
  { name: 'tablet-portrait', width: 820, height: 1180 },
  { name: 'tablet-landscape', width: 1024, height: 768 },
  { name: 'laptop', width: 1366, height: 768 },
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'wide', width: 1920, height: 1080 },
] as const

// Restarting opens another draft and hides chapter explanations in the shared 408 fixture.
async function restoreWalkthrough(page: Page) {
  await page.getByRole('button', { name: '先学后测', exact: true }).click()
  await expect(page.getByRole('button', { name: '这一步怎么来的？' })).toBeVisible()
  await openPane(page, '资料与目录')
  await page.getByRole('button', { name: '删除学习记录', exact: true }).click()
  await page.getByRole('button', { name: '永久删除学习记录' }).click()
  await expect(page.getByText('已删除本空间的学习记录。')).toBeVisible()
  await openPane(page, '学习主区')
}

test.describe('Editorial Academic Stone three-pane redesign (Variant A)', () => {
  test('viewport-fit=cover, Variant A palette tokens, and single-row desktop top bar', async ({ page }) => {
    await page.goto('/')

    // viewport-fit=cover and safe-area inset padding in stylesheet
    const viewport = await page.locator('meta[name="viewport"]').getAttribute('content')
    expect(viewport).toContain('viewport-fit=cover')
    const hasSafeAreaCss = await page.evaluate(() => {
      for (const sheet of Array.from(document.styleSheets)) {
        try {
          for (const rule of Array.from(sheet.cssRules)) {
            if (rule.cssText.includes('safe-area-inset-top') && rule.cssText.includes('safe-area-inset-bottom')) {
              return true
            }
          }
        } catch {
          // ignore cross-origin stylesheets
        }
      }
      return false
    })
    expect(hasSafeAreaCss).toBe(true)

    // Editorial Academic Stone palette tokens from DESIGN.md
    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(250, 250, 249)') // #FAFAF9
    const primaryBtn = page.getByRole('button', { name: '下一张' })
    await expect(primaryBtn).toHaveCSS('background-color', 'rgb(24, 24, 27)') // #18181B
    await expect(primaryBtn).toHaveCSS('color', 'rgb(255, 255, 255)')

    // Top bar holds Space selector + inline create, compact Scope trigger, 3-option StudyMode, and sprint toggle
    await expect(page.getByRole('combobox', { name: '切换学习空间' })).toBeVisible()
    await expect(page.getByRole('button', { name: '新建空间' })).toBeVisible()

    const modes = page.getByRole('group', { name: '学习模式' })
    await expect(modes.getByRole('button', { name: '先学后测', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await expect(modes.getByRole('button', { name: '直接测', exact: true })).toHaveAttribute('aria-pressed', 'false')
    await expect(modes.getByRole('button', { name: '逐题练', exact: true })).toHaveAttribute('aria-pressed', 'false')

    const sprintToggle = page.getByRole('button', { name: '10 分钟冲刺' })
    await expect(sprintToggle).toBeVisible()

    // Scope trigger stays compact (does not spill all 408 units across the bar until opened)
    const scopeTrigger = page.getByRole('button', { name: /当前范围/ })
    await expect(scopeTrigger).toBeVisible()
    await expect(page.getByRole('list', { name: '学科覆盖范围' })).toHaveCount(0)
    await scopeTrigger.click()
    await expect(page.getByRole('list', { name: '学科覆盖范围' })).toBeVisible()
    await expect(page.getByText('调整学习范围')).toBeVisible()
    await scopeTrigger.click()
    await expect(page.getByRole('list', { name: '学科覆盖范围' })).toHaveCount(0)

    await openPane(page, '资料与目录')
    const outline = page.getByRole('navigation', { name: '本章目录' })
    await expect(outline.getByRole('button', { name: /进出顺序/ })).toContainText('阅读中')

    if (page.viewportSize()!.width === 1440) {
      const topbar = page.locator('.om-topbar')
      const box = (await topbar.boundingBox())!
      expect(box.height).toBeGreaterThanOrEqual(48)
      expect(box.height).toBeLessThanOrEqual(52)

      // All three StudyMode buttons sit on one single row
      const [m1, m2, m3] = await Promise.all(
        ['先学后测', '直接测', '逐题练'].map((name) => modes.getByRole('button', { name, exact: true }).boundingBox()),
      )
      expect(Math.abs(m1!.y - m2!.y)).toBeLessThanOrEqual(1)
      expect(Math.abs(m2!.y - m3!.y)).toBeLessThanOrEqual(1)
    }
  })

  test('left pane holds SourceDocuments above outline; center Focus Stage stays <= 760px with inline AI follow-up', async ({
    page,
    request,
  }) => {
    const created = await request.post('/api/spaces', { data: { subject: '经济学', chapter: 'IS-LM' } })
    const { id } = await created.json()
    try {
      await request.post('/api/spaces/' + id + '/documents', {
        data: { name: '宏经讲义', text: 'IS-LM\n政府购买增加使 IS 曲线右移。' },
      })
      await page.goto('/?space=' + id)

      await openPane(page, '资料与目录')
      const leftPane = page.getByRole('complementary', { name: '资料与目录' })
      const materials = leftPane.getByRole('region', { name: '学习资料' })
      const outline = leftPane.getByRole('navigation', { name: '本章目录' })
      await expect(materials).toBeVisible()
      await expect(outline).toBeVisible()

      // Materials sits above the chapter outline inside the left pane
      const matBox = (await materials.boundingBox())!
      const outlineBox = (await outline.boundingBox())!
      expect(matBox.y + matBox.height).toBeLessThanOrEqual(outlineBox.y + 1)
      await expect(materials.getByRole('region', { name: 'AI 辅导' })).toHaveCount(0)

      // Center column does NOT contain SourceDocuments, stays <= 760px, and hosts inline AI follow-up
      await openPane(page, '学习主区')
      const article = page.getByRole('article')
      await expect(article.getByRole('region', { name: '学习资料' })).toHaveCount(0)
      const articleBox = (await article.boundingBox())!
      expect(articleBox.width).toBeLessThanOrEqual(760)

      const centerPane = page.getByRole('region', { name: '学习主区' })
      await expect(centerPane.getByRole('region', { name: 'AI 辅导' })).toBeVisible()
    } finally {
      await request.delete('/api/spaces/' + id)
    }
  })

  test('right pane exposes three keyboard-operable tabs; diagram mounts only in Tab 1 and Connection lives in Tab 3', async ({
    page,
  }) => {
    await page.goto('/')
    await openPane(page, '证据与账本')
    const rightPane = page.getByRole('complementary', { name: '证据与账本' })
    const tablist = rightPane.getByRole('tablist', { name: '右栏功能切换' })
    await expect(tablist).toBeVisible()

    const evidenceTab = tablist.getByRole('tab', { name: '证据与图示' })
    const ledgerTab = tablist.getByRole('tab', { name: '掌握账本' })
    const privacyTab = tablist.getByRole('tab', { name: '模型与隐私' })
    await expect(evidenceTab).toHaveAttribute('aria-selected', 'true')
    await expect(ledgerTab).toHaveAttribute('aria-selected', 'false')
    await expect(privacyTab).toHaveAttribute('aria-selected', 'false')

    // Tab 1 mounts the circular-queue diagram on the 408 space and inline citation
    const panel = rightPane.getByRole('tabpanel')
    await expect(panel.getByRole('figure', { name: '循环队列图解' })).toBeVisible()
    await expect(panel).toContainText('OpenMind 数据结构讲义')

    // ArrowRight moves to Tab 2 (掌握账本) and unmounts diagram
    await evidenceTab.focus()
    await page.keyboard.press('ArrowRight')
    await expect(ledgerTab).toBeFocused()
    await expect(ledgerTab).toHaveAttribute('aria-selected', 'true')
    await expect(page.getByRole('figure')).toHaveCount(0)

    // ArrowRight moves to Tab 3 (模型与隐私), hosting Connection & Consent (removed from left pane)
    await page.keyboard.press('ArrowRight')
    await expect(privacyTab).toBeFocused()
    await expect(privacyTab).toHaveAttribute('aria-selected', 'true')
    await expect(panel.getByLabel('Server URL')).toBeVisible()
    await expect(panel.getByLabel('ACCESS_TOKEN')).toBeVisible()
    await expect(panel.getByRole('button', { name: '检查并连接' })).toBeVisible()
    await expect(page.getByRole('complementary', { name: '资料与目录' }).getByLabel('Server URL')).toHaveCount(0)

    // Home returns focus & selection to Tab 1 and remounts the diagram
    await page.keyboard.press('Home')
    await expect(evidenceTab).toBeFocused()
    await expect(evidenceTab).toHaveAttribute('aria-selected', 'true')
    await expect(panel.getByRole('figure', { name: '循环队列图解' })).toBeVisible()
  })

  test('desktop keeps BatchAnswerSheet mounted across right-pane tab switches and Ctrl+J collapse, guards shortcuts, and preserves Left->Center->Right DOM order off-quiz', async ({
    page,
  }) => {
    test.skip(page.viewportSize()!.width < 1100, 'Desktop three-pane quiz docking and shortcuts apply >= 1100px')
    await page.goto('/')
    await expect(page.getByRole('article')).toBeVisible()

    // Non-quiz views render Left -> Center -> Right in natural DOM order
    const domOrder = await page.evaluate(() => {
      const left = document.querySelector('.om-pane-left')!
      const center = document.querySelector('.om-pane-center')!
      const right = document.querySelector('.om-pane-right')!
      return {
        leftBeforeCenter: Boolean(left.compareDocumentPosition(center) & Node.DOCUMENT_POSITION_FOLLOWING),
        centerBeforeRight: Boolean(center.compareDocumentPosition(right) & Node.DOCUMENT_POSITION_FOLLOWING),
      }
    })
    expect(domOrder).toEqual({ leftBeforeCenter: true, centerBeforeRight: true })

    // Collapse buttons report truthful aria-expanded polarity
    const leftToggle = page.getByRole('button', { name: '折叠左栏' })
    const rightToggle = page.getByRole('button', { name: '折叠右栏' })
    await expect(leftToggle).toHaveAttribute('aria-expanded', 'true')
    await expect(rightToggle).toHaveAttribute('aria-expanded', 'true')

    // Ctrl+Shift+J must NOT collapse the right pane
    await page.keyboard.press('Control+Shift+J')
    await expect(rightToggle).toHaveAttribute('aria-expanded', 'true')
    await expect(page.getByRole('complementary', { name: '证据与账本' })).toBeVisible()
    await page.keyboard.press('Control+Alt+b')
    await expect(leftToggle).toHaveAttribute('aria-expanded', 'true')
    await page.keyboard.press('Control+b')
    await expect(leftToggle).toHaveAttribute('aria-expanded', 'false')
    await page.keyboard.press('Control+b')
    await expect(leftToggle).toHaveAttribute('aria-expanded', 'true')

    // Enter quiz and create an unsaved draft state
    await page.getByRole('button', { name: '直接测', exact: true }).click()
    const sheet = page.getByLabel('批量作答')
    const sheetNav = page.getByRole('navigation', { name: '测验题号' })
    const submit = page.getByRole('button', { name: '确认交卷' })
    await expect(sheet).toBeVisible()

    await page.route('**/draft', (route) => route.fulfill({ status: 503 }))
    await sheet.fill('A,B,C,D,A')
    await expect(sheetNav.getByRole('status')).toContainText('尚未保存')
    await expect(sheetNav.getByRole('button', { name: '重试保存' })).toBeVisible()

    // Ctrl+J while focused inside #sheet textarea must NOT collapse the right pane
    await sheet.focus()
    await page.keyboard.press('Control+j')
    await expect(rightToggle).toHaveAttribute('aria-expanded', 'true')

    // Switching Right Pane to 模型与隐私 keeps #sheet, 尚未保存, 重试保存, and 确认交卷 mounted and visible
    await page.getByRole('tablist', { name: '右栏功能切换' }).getByRole('tab', { name: '模型与隐私' }).click()
    await expect(page.getByLabel('Server URL')).toBeVisible()
    await expect(sheet).toBeVisible()
    await expect(sheet).toHaveValue('A,B,C,D,A')
    await expect(sheetNav.getByRole('status')).toContainText('尚未保存')
    await expect(sheetNav.getByRole('button', { name: '重试保存' })).toBeVisible()
    await expect(submit).toBeVisible()

    // Pressing Ctrl+J outside inputs collapses right pane and falls back to rendering BatchAnswerSheet inline in Center
    await page.getByRole('heading', { name: '章节测验' }).click()
    await page.keyboard.press('Control+j')
    await expect(rightToggle).toHaveAttribute('aria-expanded', 'false')
    await expect(page.getByRole('complementary', { name: '证据与账本' })).toBeHidden()
    await expect(sheet).toBeVisible()
    await expect(sheet).toHaveValue('A,B,C,D,A')
    await expect(sheetNav.getByRole('button', { name: '重试保存' })).toBeVisible()
    await expect(submit).toBeVisible()

    // Pressing Ctrl+J again restores right pane and re-docks BatchAnswerSheet to the right of <article>
    await page.keyboard.press('Control+j')
    await expect(rightToggle).toHaveAttribute('aria-expanded', 'true')
    const articleBox = (await page.getByRole('article').boundingBox())!
    const sheetBox = (await sheetNav.boundingBox())!
    expect(articleBox.x + articleBox.width).toBeLessThan(sheetBox.x)

    // Clean up route and leave quiz cleanly
    await page.unroute('**/draft')
    await sheetNav.getByRole('button', { name: '重试保存' }).click()
    await expect(sheetNav.getByRole('status')).toHaveText('已保存')
    await submit.click()
    await expect(page.getByRole('region', { name: '交卷摘要' })).toBeFocused()
    await restoreWalkthrough(page)
  })

  test('Ctrl+Enter in the desktop answer sheet respects validation and explicit blank confirmation', async ({ page }) => {
    test.skip(page.viewportSize()!.width < 1100, 'Desktop keyboard shortcut')
    await page.goto('/')
    await page.getByRole('button', { name: '直接测', exact: true }).click()
    const sheet = page.getByLabel('批量作答')
    const submit = page.getByRole('button', { name: '确认交卷' })
    for (const draft of ['A,E,?,跳,D', 'A,,?,跳,D']) {
      await sheet.fill(draft)
      await expect(submit).toBeDisabled()
      await sheet.press('Control+Enter')
      await expect(sheet).toHaveValue(draft)
      await expect(page.getByRole('region', { name: '交卷摘要' })).toHaveCount(0)
    }
    await page.getByLabel('确认留空').check()
    await expect(submit).toBeEnabled()
    await sheet.press('Control+Enter')
    const summary = page.getByRole('region', { name: '交卷摘要' })
    await expect(summary).toBeFocused()
    await expect(summary).toContainText('未答 1')
    await restoreWalkthrough(page)
  })

  test('desktop offline alert renders visibly above the three panes and Tab 3 reports error badge when offline', async ({
    page,
  }) => {
    test.skip(page.viewportSize()!.width < 1100, 'Desktop three-pane alert placement applies >= 1100px')
    await page.goto('/')
    await page.getByRole('button', { name: '直接测', exact: true }).click()
    const sheet = page.getByLabel('批量作答')
    await sheet.fill('A,B,C')
    await expect(page.getByRole('navigation', { name: '测验题号' }).getByRole('status')).toHaveText('已保存')

    await page.route('**/api/**', (route) => route.abort('internetdisconnected'))
    await page.reload()

    const alert = page.getByRole('alert').filter({ hasText: '离线' })
    await expect(alert).toBeVisible()
    const [alertBox, centerBox, rightBox] = await Promise.all([
      alert.boundingBox(),
      page.getByRole('region', { name: '学习主区' }).boundingBox(),
      page.getByRole('complementary', { name: '证据与账本' }).boundingBox(),
    ])
    expect(alertBox!.y).toBeGreaterThanOrEqual(0)
    expect(alertBox!.y + alertBox!.height).toBeLessThanOrEqual(page.viewportSize()!.height)
    expect(alertBox!.y + alertBox!.height).toBeLessThanOrEqual(centerBox!.y + 1)
    expect(alertBox!.y + alertBox!.height).toBeLessThanOrEqual(rightBox!.y + 1)

    await page.getByRole('tablist', { name: '右栏功能切换' }).getByRole('tab', { name: '模型与隐私' }).click()
    const connectionPanel = page.getByRole('region', { name: '后端连接与同步' })
    await expect(connectionPanel).toContainText('连接异常')
    await expect(connectionPanel).not.toContainText('已连接本站')

    await page.unroute('**/api/**')
    await page.reload()
    await page.getByLabel('确认留空').check()
    await page.getByRole('button', { name: '确认交卷' }).click()
    await expect(page.getByRole('region', { name: '交卷摘要' })).toBeFocused()
    await restoreWalkthrough(page)
  })

  test('right-pane tabs, exclusive top drawers and active sprint controls keep keyboard focus', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('article')).toBeVisible()

    // All 3 aria-controls IDREFs resolve to mounted role="tabpanel" elements with tabIndex=0
    const ariaCheck = await page.evaluate(() => {
      const tabs = Array.from(document.querySelectorAll('[aria-label="右栏功能切换"] [role="tab"]'))
      const controls = tabs.map((tab) => {
        const id = tab.getAttribute('aria-controls')
        const panel = id ? document.getElementById(id) : null
        return {
          id,
          exists: !!panel,
          role: panel?.getAttribute('role'),
          tabIndex: panel?.getAttribute('tabindex'),
        }
      })
      const nestedAside = document.querySelectorAll('aside aside').length
      const rolelessDivLabel = document.querySelectorAll('div[aria-label]:not([role])').length
      return { controls, nestedAside, rolelessDivLabel }
    })
    expect(ariaCheck.controls).toEqual([
      { id: 'om-rpanel-evidence', exists: true, role: 'tabpanel', tabIndex: '0' },
      { id: 'om-rpanel-ledger', exists: true, role: 'tabpanel', tabIndex: '0' },
      { id: 'om-rpanel-privacy', exists: true, role: 'tabpanel', tabIndex: '0' },
    ])
    expect(ariaCheck.nestedAside).toBe(0)
    expect(ariaCheck.rolelessDivLabel).toBe(0)

    // Top-bar inline drawers are mutually exclusive
    await page.getByRole('button', { name: /当前范围/ }).click()
    await expect(page.getByRole('list', { name: '学科覆盖范围' })).toBeVisible()
    await page.getByRole('button', { name: '新建空间' }).click()
    await expect(page.getByRole('region', { name: '新建学习空间' })).toBeVisible()
    await expect(page.getByRole('list', { name: '学科覆盖范围' })).toHaveCount(0)
    await page.getByRole('button', { name: '10 分钟冲刺', exact: true }).click()
    await expect(page.getByRole('button', { name: '还剩 10 分钟' })).toBeVisible()
    await expect(page.getByRole('region', { name: '新建学习空间' })).toHaveCount(0)

    // Active sprint top-bar button focuses sprint status section cleanly instead of being a no-op
    await page.getByRole('button', { name: '还剩 10 分钟' }).click()
    await page.getByRole('button', { name: '开始冲刺' }).click()
    const sprintStatus = page.getByRole('region', { name: '冲刺状态' })
    await expect(sprintStatus).toBeVisible()
    const activeSprintBtn = page.getByRole('button', { name: /冲刺中/ })
    await activeSprintBtn.click()
    await expect(sprintStatus).toBeFocused()
    await page.getByRole('button', { name: '看答案' }).click()
    await expect(page.getByRole('region', { name: '变式练习' })).toContainText('已看解析')
    await page.getByRole('button', { name: '退出冲刺' }).click()
    await restoreWalkthrough(page)

    // Card 2 (text-only citation, no diagram) never renders leaked prototype copy in Tab 1
    await page.getByRole('button', { name: '下一张' }).click()
    await openPane(page, '证据与账本')
    const rightPane = page.getByRole('complementary', { name: '证据与账本' })
    await expect(rightPane).not.toContainText(/按需图示挂载状态|仅文本证据|未声明交互图示/)
    await openPane(page, '学习主区')
    await page.getByRole('button', { name: '上一张' }).click()

    // Submit a quiz: fresh submit focuses 交卷摘要, then ArrowRight walks Tab 1 -> Tab 2 -> Tab 3 without focus theft
    await page.getByRole('button', { name: '直接测', exact: true }).click()
    await page.getByLabel('批量作答').fill('A,B?,跳,跳,D')
    await page.getByRole('button', { name: '确认交卷' }).click()
    const summary = page.getByRole('region', { name: '交卷摘要' })
    await expect(summary).toBeFocused()

    // Tab 2 renders full MasteryState table for all 5 topics (including non-queue topics)
    const masteryTable = summary.getByRole('table', { name: '考点掌握状态' })
    await expect(masteryTable).toBeVisible()
    await expect(masteryTable).toContainText(/栈的先进后出.*独立正确 1 次/)
    await expect(masteryTable).toContainText(/共享栈.*未验证/)
    await expect(masteryTable).toContainText(/循环队列长度.*待补/)

    // Left pane shows compact mastery status badges beside topics
    await openPane(page, '资料与目录')
    const leftPane = page.getByRole('complementary', { name: '资料与目录' })
    await expect(leftPane).toContainText(/栈的先进后出.*独立正确 1 次/)
    await expect(leftPane).toContainText(/循环队列长度.*待补/)

    // ArrowRight walks Tab 1 -> Tab 2 -> Tab 3 during space.result without focus theft
    await openPane(page, '证据与账本')
    const tablist = rightPane.getByRole('tablist', { name: '右栏功能切换' })
    const evidenceTab = tablist.getByRole('tab', { name: '证据与图示' })
    const ledgerTab = tablist.getByRole('tab', { name: '掌握账本' })
    const privacyTab = tablist.getByRole('tab', { name: '模型与隐私' })
    await evidenceTab.click()
    await evidenceTab.focus()
    await page.keyboard.press('ArrowRight')
    await expect(ledgerTab).toBeFocused()
    await expect(ledgerTab).toHaveAttribute('aria-selected', 'true')
    await page.keyboard.press('ArrowRight')
    await expect(privacyTab).toBeFocused()
    await expect(privacyTab).toHaveAttribute('aria-selected', 'true')

    await restoreWalkthrough(page)
  })

  test('the ledger announces unresolved convention conflicts before the quiz', async ({ page, request }) => {
    const created = await request.post('/api/spaces', { data: { subject: '数据结构冲突', chapter: '队列' } })
    const { id } = await created.json()
    try {
      await request.post('/api/spaces/' + id + '/documents', { data: { name: '书一', text: 'rear 指向队尾元素。' } })
      await request.post('/api/spaces/' + id + '/documents', { data: { name: '书二', text: 'rear 指向下一个空位。' } })
      await page.goto('/?space=' + id)
      await openPane(page, '证据与账本')
      await page.getByRole('tablist', { name: '右栏功能切换' }).getByRole('tab', { name: '掌握账本' }).click()
      const ledger = page.getByRole('tabpanel', { name: '掌握账本' })
      await expect(ledger.getByRole('alert')).toContainText('约定冲突提醒')
      await expect(ledger.getByRole('alert')).toContainText('相关考点暂停计分')
      await expect(ledger.getByRole('alert')).toHaveCSS('border-radius', '11px')
      await openPane(page, '学习主区')
      await expect(page.getByRole('region', { name: '教材约定冲突' })).toHaveCSS('border-radius', '11px')
      await openPane(page, '资料与目录')
      await expect(page.locator('.source').first()).toHaveCSS('border-radius', '11px')
      // Personal space reading ledger must not use nested <aside>
      expect(await page.evaluate(() => document.querySelectorAll('aside aside').length)).toBe(0)
    } finally {
      await request.delete('/api/spaces/' + id)
    }
  })

  test('360x800 mobile renders in-flow 3-segment switcher and >= 44px touch targets across panes', async ({
    page,
  }) => {
    test.skip(page.viewportSize()!.width >= 1100, 'Mobile 3-segment switcher applies under 1100px')
    await page.goto('/')

    const banner = page.getByRole('banner')
    const switcher = page.getByRole('group', { name: '工作区切换' })
    await expect(switcher).toBeVisible()

    const bannerBox = (await banner.boundingBox())!
    const switcherBox = (await switcher.boundingBox())!
    expect(bannerBox.y + bannerBox.height).toBeLessThanOrEqual(switcherBox.y + 1)

    for (const label of ['资料与目录', '学习主区', '证据与账本'] as const) {
      const btn = switcher.getByRole('button', { name: label })
      await btn.click()
      await expect(btn).toHaveAttribute('aria-pressed', 'true')
      const undersized = await page
        .locator('button:visible, select:visible, input:visible, summary:visible, a:visible')
        .evaluateAll((els) =>
          els
            .filter((el) => {
              if (el instanceof HTMLInputElement && (el.type === 'checkbox' || el.type === 'radio')) return false
              return el.getBoundingClientRect().height < 44
            })
            .map((el) => `${el.tagName}:${el.textContent?.trim()}:${el.getBoundingClientRect().height.toFixed(1)}`),
        )
      expect(undersized).toEqual([])
    }

    // Tab 2 "直接开始本章测验" switches mobile immediately into Center quiz
    await page.getByRole('tablist', { name: '右栏功能切换' }).getByRole('tab', { name: '掌握账本' }).click()
    await page.getByRole('button', { name: '直接开始本章测验' }).click()
    await expect(switcher.getByRole('button', { name: '学习主区' })).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByRole('heading', { name: '章节测验' })).toBeVisible()

    // Quiz links (回到答题卡) and checkbox label (确认留空) meet >= 44px at 360x800
    await expect(page.getByRole('link', { name: '回到答题卡' })).toBeVisible()
    await expect(page.getByRole('checkbox', { name: '确认留空' })).toBeVisible()
    const quizTargets = await page
      .locator('a:visible, label:has(input[type="checkbox"]):visible')
      .evaluateAll((els) =>
        els
          .filter((el) => el.getBoundingClientRect().height < 44)
          .map((el) => `${el.tagName}:${el.textContent?.trim()}:${el.getBoundingClientRect().height.toFixed(1)}`),
      )
    expect(quizTargets).toEqual([])

    // Submit quiz, click RemediationQueue #question_id link on mobile -> switches to Center & scrolls target into view
    await page.getByLabel('批量作答').fill('A,跳,跳,跳,D')
    await page.getByRole('button', { name: '确认交卷' }).click()
    const summary = page.getByRole('region', { name: '交卷摘要' })
    const jumpLink = summary.getByRole('link', { name: /第 5 题.*循环队列长度/ })
    await expect(jumpLink).toBeVisible()
    expect((await jumpLink.boundingBox())!.height).toBeGreaterThanOrEqual(44)
    await jumpLink.click()
    await expect(switcher.getByRole('button', { name: '学习主区' })).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('#queue-length')).toBeInViewport()
    await openPane(page, '证据与账本')
    await jumpLink.press('Enter')
    const target = page.locator('#queue-length')
    await expect(target).toBeFocused()
    await expect(target.getByRole('heading')).toBeInViewport()
    await page.keyboard.press('Tab')
    await expect(target.getByRole('button', { name: '提出异议' })).toBeFocused()

    await restoreWalkthrough(page)
    await page.getByRole('button', { name: '10 分钟冲刺', exact: true }).click()
    await page.getByRole('button', { name: '还剩 10 分钟' }).click()
    await page.getByText('调整顺序和用时').click()
    await expect(page.getByRole('region', { name: '冲刺预览' }).getByRole('checkbox').first()).toBeVisible()
    const sprintCheckboxes = await page
      .locator('.sprint label:has(input[type="checkbox"]):visible')
      .evaluateAll((els) =>
        els
          .filter((el) => el.getBoundingClientRect().height < 44)
          .map((el) => `${el.textContent?.trim()}:${el.getBoundingClientRect().height.toFixed(1)}`),
      )
    expect(sprintCheckboxes).toEqual([])

    // Missing space "返回学习空间" link >= 44px on mobile
    await page.goto('/?space=99999999-9999-4999-8999-999999999999')
    const backHome = page.getByRole('link', { name: '返回学习空间' })
    await expect(backHome).toBeVisible()
    expect((await backHome.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  })

  test('Tailwind utility cascade wins over base element styles and single-button Tutor stays compact', async ({
    page,
    request,
  }) => {
    test.skip(page.viewportSize()!.width < 1100, 'Desktop width check for single-button Tutor and Tailwind cascade')
    await page.goto('/')
    await page.getByRole('button', { name: '逐题练', exact: true }).click()
    const practiceBtn = page.getByRole('button', { name: /^练习 · / }).first()
    await expect(practiceBtn).toBeVisible()
    await expect(practiceBtn).toHaveCSS('flex-direction', 'column')
    await expect(practiceBtn).not.toHaveCSS('align-items', 'center')
    const [btnBox0, labelBox] = await Promise.all([
      practiceBtn.boundingBox(),
      practiceBtn.locator('span').first().boundingBox(),
    ])
    expect(labelBox!.x - btnBox0!.x).toBeLessThanOrEqual(20)
    await page.getByRole('button', { name: '看答案' }).click()
    await expect(page.getByRole('region', { name: '变式练习' })).toContainText('已看解析')
    await restoreWalkthrough(page)

    const created = await request.post('/api/spaces', { data: { subject: '级联验证', chapter: '样章' } })
    const { id } = await created.json()
    try {
      await request.post('/api/spaces/' + id + '/documents', {
        data: { name: '笔记', text: '样章\n单按钮追问不应拉宽。' },
      })
      await page.goto('/?space=' + id)
      const article = page.getByRole('article')
      const genBtn = article.getByRole('button', { name: '生成本页变式' })
      await expect(genBtn).toBeVisible()
      const [articleBox, btnBox] = await Promise.all([article.boundingBox(), genBtn.boundingBox()])
      expect(btnBox!.width).toBeLessThan(articleBox!.width * 0.6)
    } finally {
      await request.delete('/api/spaces/' + id)
    }
  })

  for (const vp of HANDOFF_VIEWPORTS) {
    test(`zero horizontal overflow across handoff viewport ${vp.name} (${vp.width}x${vp.height})`, async ({
      page,
    }, testInfo) => {
      test.skip(testInfo.project.name !== 'desktop', 'Run the 9-viewport matrix once per suite pass')
      await page.setViewportSize({ width: vp.width, height: vp.height })
      await page.goto('/')
      await expect(page.getByRole('heading', { name: '栈和队列，谁先离开？' })).toBeVisible()

      const overflow = await page.evaluate(() => {
        const docOverflow = document.documentElement.scrollWidth - document.documentElement.clientWidth
        const main = document.querySelector('main')
        const mainOverflow = main ? main.scrollWidth - main.clientWidth : 0
        const clippedControls = Array.from(document.querySelectorAll('button, select, input, a'))
          .filter((el) => {
            const rect = el.getBoundingClientRect()
            return rect.width > 0 && rect.height > 0 && rect.right > window.innerWidth + 0.5
          })
          .map((el) => `${el.tagName}:${el.textContent?.trim()}:${Math.round(el.getBoundingClientRect().right)}>${window.innerWidth}`)
        return { docOverflow, mainOverflow, clippedControls }
      })

      expect(overflow.docOverflow).toBeLessThanOrEqual(0)
      expect(overflow.mainOverflow).toBeLessThanOrEqual(0)
      expect(overflow.clippedControls).toEqual([])

      const outDir = path.resolve(import.meta.dirname, '..', 'test-results', 'redesign-matrix')
      mkdirSync(outDir, { recursive: true })
      await page.screenshot({ path: path.join(outDir, `${vp.name}-${vp.width}x${vp.height}.png`) })
    })
  }
})
