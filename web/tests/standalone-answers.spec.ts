import { expect, test } from '@playwright/test'
import { openPane, openSettings } from './nav'

test('Tutor renders streamed Markdown and TeX without loading model-supplied media', async ({ page }) => {
  const code = 'const raw = String.raw`\\(x\\) and $$y$$`'
  const wide = '0123456789'.repeat(15)
  const parts = [
    '## 面积 Area\n\n**半径**为 $r$，则 \\(A=\\pi ',
    'r^2\\)。\n\n\\[\\frac{A}{2}=\\frac{\\pi r^2}{2}\\]\n\n$$A=\\pi r^2$$\n\n',
    '| 参数 | Value |\n| --- | --- |\n| r | ' + wide + ' |\n\n',
    '`\\[literal\\]`\n\n```js\n' + code + '\n`',
    '``\n\n![示意图](https://images.invalid/private.png)\n\n',
    '<script>document.title = "Injected"</script>\n\n[查看](javascript:alert(1))',
  ]
  const images: string[] = []
  await page.route('https://images.invalid/**', route => {
    images.push(route.request().url())
    return route.abort()
  })
  await page.route('https://tutor.example/v1/chat/completions', route => {
    if (!route.request().postDataJSON().stream)
      return route.fulfill({ json: { choices: [{ message: { content: 'OK' } }] } })
    const events = parts.map((content, i) => 'data: ' + JSON.stringify({
      choices: [{ delta: { content }, finish_reason: i === parts.length - 1 ? 'stop' : null }],
    }))
    return route.fulfill({ contentType: 'text/event-stream', body: [...events, 'data: [DONE]', ''].join('\n\n') })
  })
  await page.goto('/')
  await openSettings(page)
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await button('模型与检索').click()
  await page.getByLabel('服务地址', { exact: true }).fill('https://tutor.example/v1')
  await page.getByLabel('主模型', { exact: true }).fill('study')
  await page.getByLabel('任务模型', { exact: true }).fill('quick')
  await button('检查并保存').click()
  await expect(page.getByText('连接成功，已保存。')).toBeVisible()
  await button('关闭设置').click()
  await openPane(page, '学习主区')
  const tutor = page.getByRole('region', { name: 'AI 辅导' })
  await tutor.getByLabel('向 AI 追问').fill('Explain 圆的面积')
  await tutor.getByRole('button', { name: '发送', exact: true }).click()
  const answer = tutor.getByRole('region', { name: 'AI 回答' }).locator('.vf-answer')
  await expect(answer.getByRole('heading', { name: '面积 Area' })).toBeVisible()
  await expect(answer.locator('strong')).toHaveText('半径')
  await expect(answer.locator('.katex math')).toHaveCount(4)
  await expect(answer.locator('.katex-display')).toHaveCount(2)
  await expect(answer.getByRole('cell', { name: wide })).toBeVisible()
  await expect(answer.locator('p code')).toHaveText('\\[literal\\]')
  await expect(answer.locator('pre code')).toHaveText(code)
  await expect(answer).toContainText('示意图')
  await expect(answer.locator('img, script, a')).toHaveCount(0)
  expect(images).toEqual([])
  expect(await answer.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(page.url()).origin })
  await answer.getByRole('button', { name: '复制代码' }).click()
  await expect(answer.getByRole('button', { name: '已复制' })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(code)
})
