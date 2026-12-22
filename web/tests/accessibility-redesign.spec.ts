import { mkdirSync } from 'node:fs'
import path from 'node:path'
import { expect, test } from '@playwright/test'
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

  test('360x800 mobile renders in-flow 3-segment switcher and >= 44px touch targets across panes', async ({
    page,
  }) => {
    test.skip(page.viewportSize()!.width >= 1100, 'Mobile 3-segment switcher applies under 1100px')
    await page.goto('/')

    const banner = page.getByRole('banner')
    const switcher = page.getByRole('tablist', { name: '工作区切换' })
    await expect(switcher).toBeVisible()

    const bannerBox = (await banner.boundingBox())!
    const switcherBox = (await switcher.boundingBox())!
    expect(bannerBox.y + bannerBox.height).toBeLessThanOrEqual(switcherBox.y + 1)

    for (const label of ['资料与目录', '学习主区', '证据与账本'] as const) {
      await switcher.getByRole('tab', { name: label }).click()
      const undersized = await page.locator('button:visible, select:visible, input:visible, summary:visible').evaluateAll((els) =>
        els
          .filter((el) => {
            if (el instanceof HTMLInputElement && (el.type === 'checkbox' || el.type === 'radio')) return false
            return el.getBoundingClientRect().height < 44
          })
          .map((el) => `${el.tagName}:${el.textContent?.trim()}:${el.getBoundingClientRect().height.toFixed(1)}`),
      )
      expect(undersized).toEqual([])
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
