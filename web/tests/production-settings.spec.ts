import { expect, test } from '@playwright/test'
import { openPane } from './nav'

test.use({ hasTouch: true, reducedMotion: 'reduce' })

test('settings stay readable by touch before and after importing a source', async ({ page }, info) => {
  test.slow()
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const settings = page.getByRole('region', { name: /^(个人设置|Personal settings)$/ })
  async function capture(name: string) {
    await page.evaluate(() => document.fonts.ready)
    const misses = await settings.locator('button, summary, select, textarea, input:not([type=checkbox], [type=file]), label:has(input:is([type=checkbox], [type=file]))')
      .evaluateAll(items => items.flatMap(item => {
        if (!item.getClientRects().length) return []
        const { width, height, left, right } = item.getBoundingClientRect()
        if (width >= 44 && height >= 44 && left >= 0 && right <= innerWidth && item.scrollWidth <= item.clientWidth + 1) return []
        return [{ label: item.textContent, left, right, height, width, scrollWidth: item.scrollWidth }]
      }))
    await page.screenshot({ path: info.outputPath(name + '.png') })
    expect.soft(misses, name).toEqual([])
  }

  await page.goto('/')
  await button('模型设置').tap()
  await expect(settings.getByLabel('服务地址')).toHaveValue('')
  await expect(settings.getByRole('region', { name: '检索索引' })).toHaveCount(0)
  await capture('provider-empty')
  await button('关闭设置').tap()
  await expect(button('模型设置')).toBeFocused()
  await button('配置服务').tap()
  await page.keyboard.press('Escape')
  await expect(button('配置服务')).toBeFocused()
  const composer = page.getByRole('textbox', { name: '输入问题' })
  await composer.fill('知隅')
  await composer.press('Enter')
  await button('关闭设置').tap()
  await expect(composer).toBeFocused()
  await expect(composer).toHaveValue('知隅')
  await button('新建空间').tap()
  await page.getByLabel('学科名称').fill('知隅')
  await page.getByLabel('当前章节').fill('交互图示')
  await button('创建并进入').tap()
  await openPane(page, '资料与目录')
  await button('导入资料').tap()
  await page.locator('input[data-import]').setInputFiles('../docs/interactive-widgets.md')
  await expect(page.locator('[data-stage=ready]').first()).toBeVisible()
  await button('设置').tap()
  for (const en of [false, true]) {
    const t = (zh: string, english: string) => en ? english : zh
    const shot = (name: string) => capture(name + (en ? '-en-dark' : '-zh-light'))
    if (en) {
      await button('外观').tap()
      await button('深色').tap()
      await button('通用').tap()
      await settings.getByLabel('界面语言').selectOption('en-US')
    }
    await expect(settings.getByLabel(t('模型输出语言', 'Model output language'))).toBeInViewport({ ratio: 1 })
    await shot('general')
    await button(t('外观', 'Appearance')).tap()
    const themes = settings.getByRole('group', { name: t('主题', 'Theme') })
    await expect(themes.getByRole('button')).toHaveCount(6)
    await expect(themes.getByRole('button').last()).toBeInViewport({ ratio: 1 })
    await shot('appearance')
    await button(t('模型与检索', 'Models and retrieval')).tap()
    await expect(settings.getByLabel(t('主模型', 'Main model'))).toBeInViewport({ ratio: 1 })
    await shot('providers')
    const index = settings.getByRole('region', { name: t('检索索引', 'Search index') })
    await expect(index).toContainText(t('共 1 份资料', '1 source'))
    await index.getByLabel(t('向量数据库', 'Vector database')).selectOption('qdrant')
    await index.getByLabel(t('Qdrant 密钥', 'Qdrant key')).scrollIntoViewIfNeeded()
    await shot('index')
    await button(t('就绪度', 'Readiness')).tap()
    await expect(settings.getByRole('listitem')).toHaveCount(8)
    await shot('readiness')
    await button(t('记忆与技能', 'Memory and skills')).tap()
    await expect(page.getByRole('main')).toBeHidden()
    await expect(settings.locator('summary').filter({ hasText: t('学习档案', 'Learner profile') })).toBeInViewport({ ratio: 1 })
    await shot('memory')
    await button(t('同步', 'Sync')).tap()
    await shot('sync')
    for (const [label, name] of [[t('同步中心', 'Sync hub'), 'hub'], ['WebDAV / S3', 'storage'],
      [t('离线归档', 'Offline archive'), 'archive'], [t('连接设置', 'Connection settings'), 'server']]) {
      await settings.getByText(label, { exact: true }).tap()
      if (name === 'hub') await expect(settings.getByLabel(t('同步中心地址', 'Sync hub URL'))).toBeInViewport({ ratio: 1 })
      if (name === 'storage') await expect(settings.getByLabel(t('存储地址', 'Storage URL'))).toBeInViewport({ ratio: 1 })
      if (name === 'archive') await expect(button(t('导入归档', 'Import archive'))).toBeInViewport({ ratio: 1 })
      if (name === 'server') await expect(settings.getByLabel(t('服务器地址', 'Server URL'))).toBeInViewport({ ratio: 1 })
      await shot(name)
    }
    await settings.getByText(t('连接设置', 'Connection settings'), { exact: true }).tap()
    await button(t('数据管理', 'Manage data')).tap()
    await expect(settings.getByRole('button', { name: t('删除当前空间', 'Delete current space') })).toBeVisible()
    await shot('data')
    await button(t('关于', 'About')).tap()
    await shot('about')
  }
  if (info.project.name === 'mobile') {
    await page.setViewportSize({ width: 800, height: 360 })
    const panels = [
      ['General', settings.getByLabel('Display name')],
      ['Appearance', button('Light')],
      ['Models and retrieval', settings.getByLabel('Provider URL')],
      ['Readiness', settings.getByRole('listitem').first()],
      ['Memory and skills', settings.locator('summary').filter({ hasText: 'Learner profile' })],
      ['Manage data', button('Clear space memory')],
      ['Sync', settings.getByText('Sync hub', { exact: true })],
    ] as const
    for (const [panel, control] of panels) {
      await button(panel).tap()
      await capture('landscape-' + panel.split(' ')[0].toLowerCase())
      await expect.soft(control).toBeInViewport({ ratio: 1 })
    }
    for (const [label, field] of [
      ['Sync hub', settings.getByLabel('Sync hub URL')],
      ['WebDAV / S3', settings.getByLabel('Storage URL')],
      ['Offline archive', button('Import archive')],
      ['Connection settings', settings.getByLabel('Server URL')],
    ] as const) {
      await settings.getByText(label, { exact: true }).tap()
      await capture('landscape-' + label.split(' ')[0].toLowerCase() + '-open')
      await expect.soft(field).toBeInViewport({ ratio: 1 })
    }
    const search = settings.getByRole('searchbox')
    const fits = await search.evaluate((input: HTMLInputElement) => {
      const measure = document.createElement('canvas').getContext('2d')!
      measure.font = getComputedStyle(input, '::placeholder').font
      return measure.measureText(input.placeholder).width + 16 <= input.clientWidth
    })
    expect(fits).toBe(true)
    await search.fill('Interface language')
    await search.press('Enter')
    await expect(settings.getByLabel('Interface language')).toBeFocused()
    await expect(settings.getByLabel('Interface language')).toBeInViewport({ ratio: 1 })
  }
  await button('Close settings').tap()
  await expect(button('Settings')).toBeFocused()
})
