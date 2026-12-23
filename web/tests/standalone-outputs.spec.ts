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

test('edited Q&A and cloze cards download as a real SQLite collection and TSV', async ({page}, info) => {
  const button = await source(page)
  await button('资料信息汇总').click()
  await button('按大纲生成').click()
  await expect(page.getByText('核心定义 · 运动讲义')).toBeVisible()
  await openPane(page, '资料与目录')
  await button('生成闪卡').click()
  const deck = page.getByRole('region', { name: '记忆卡组' })
  await expect(deck).toContainText('填空')
  await deck.getByLabel('正面 1').fill('速度是什么？')
  for (const format of ['tsv', 'apkg']) {
    const download = page.waitForEvent('download')
    await button('导出 .' + format).click()
    const file = await download
    expect(file.suggestedFilename()).toBe('OpenMind.' + format)
    const bytes = await (await import('node:fs/promises')).readFile(await file.path())
    if (format === 'tsv') {
      expect(bytes.toString()).toContain('速度是什么？\t')
      expect(bytes.toString()).toContain('$v=s/t$')
      expect(bytes.toString()).toContain('运动讲义')
      continue
    }
    const { unzipSync } = await import('fflate')
    const path = info.outputPath('deck.db')
    await (await import('node:fs/promises')).writeFile(path, unzipSync(bytes)['collection.anki21'])
    const { DatabaseSync } = await import('node:sqlite')
    const db = new DatabaseSync(path, {readOnly:true})
    const notes = db.prepare('SELECT flds FROM notes JOIN cards ON notes.id = cards.nid ORDER BY notes.id').all()
    db.close()
    expect(notes).toHaveLength(2)
    expect(notes[0].flds).toContain('速度是什么？')
    expect(notes[1].flds).toContain('{{c1::公式 $v=s/t$。}}')
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width)
})

test('user-confirmed question with uncertain answer creates one scoped mistake card', async ({ page }) => {
  const button = await source(page)
  await openPane(page, '学习主区')
  await page.getByText('从本页录入试题').click()
  const form = page.getByRole('form', {name:'录入试题'})
  await form.getByLabel('题型').selectOption('judge')
  await form.getByLabel('题干').fill('速度有方向吗？')
  await form.getByLabel('标准答案').selectOption('√')
  await form.getByLabel('我已核对题目、答案和出处').check()
  await button('确认录入').click()
  await expect(form.getByLabel('题干')).toHaveValue('')
  await openPane(page, '资料与目录')
  await button('按需组卷').click()
  await button('生成测验').click()
  await expect(page.getByText('自行确认', {exact:true})).toBeVisible()
  await page.getByLabel('批量作答').fill('√?')
  await button('确认交卷').click()
  await openPane(page, '资料与目录')
  await button('生成闪卡').click()
  const deck = page.getByRole('region', {name:'记忆卡组'})
  await expect(deck.getByLabel('正面 1')).toHaveValue(/速度有方向吗/)
  await expect(deck).toContainText('运动讲义 · 第 1 页')
  await expect(deck).toContainText('速度是位移随时间的变化率')
})
