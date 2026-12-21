import { execFileSync } from 'node:child_process'
import { expect, test as base } from '@playwright/test'

const test = base.extend<{ space: string }>({
  space: async ({ request }, use) => {
    const result = await request.post('/api/spaces', { data: { subject: '资料测试', chapter: '循环队列' } })
    const { id } = await result.json()
    try {
      await use(id)
    } finally {
      await request.delete('/api/spaces/' + id)
    }
  },
})

test('paste a personal chapter, edit its topics and save exclusions in this space', async ({
  page,
  space,
}) => {
  await page.goto('/?space=' + space)
  const materials = page.getByRole('region', { name: '学习资料' })
  await expect(materials).toBeVisible()
  await expect(materials).toContainText('仅在本地检索')
  await materials.getByRole('button', { name: '粘贴文字' }).click()
  await materials.getByLabel('资料名称').fill('习题小结')
  await materials.getByLabel('资料正文').fill('序言\nrear 指向尾元素\n\n循环队列\nrear 指向下一个空位')
  await materials.getByRole('button', { name: '导入文字' }).click()
  await expect(materials).toContainText('习题小结')
  await expect(materials).toContainText('共 2 页')
  await expect(materials.getByLabel('章节草稿')).toHaveValue('序言')
  await materials.getByLabel('章节草稿').fill('第三章')
  await materials.getByLabel('考点草稿').fill('队尾位置\n判满')
  await materials.getByLabel('排除第 1 页').check()
  await materials.getByRole('button', { name: '保存范围' }).press('Enter')
  await expect(materials).toContainText('已排除第 1 页')
  await page.reload()
  await materials.getByText('习题小结').click()
  await expect(materials.getByLabel('章节草稿')).toHaveValue('第三章')
  await expect(materials.getByLabel('考点草稿')).toHaveValue('队尾位置\n判满')
  await expect(materials.getByLabel('排除第 1 页')).toBeChecked()
})

test('upload a mixed PDF, correct a scan and retain typed text after a failed save', async ({
  page,
  space,
}) => {
  const buffer = execFileSync(
    'uv',
    [
      'run',
      '--locked',
      'python',
      '-c',
      `
import sys, pymupdf
with pymupdf.open() as pdf:
    pdf.new_page().insert_text((40, 40), "Queues")
    pdf.new_page()
    sys.stdout.buffer.write(pdf.tobytes())`,
    ],
    { cwd: '..' },
  )
  await page.goto('/?space=' + space)
  const materials = page.getByRole('region', { name: '学习资料' })
  await materials.getByRole('button', { name: '上传 PDF' }).click({ timeout: 3000 })
  const upload = materials.getByLabel('选择 PDF 文件')
  await upload.setInputFiles({ name: '讲义.pdf', mimeType: 'application/pdf', buffer })
  await materials.getByRole('button', { name: '导入 PDF' }).click()
  await expect(materials).toContainText('讲义.pdf')
  await expect(materials).toContainText('共 2 页')
  await expect(materials).toContainText('第 2 页未解析')
  const input = materials.getByLabel('补录第 2 页')
  await input.fill('队列采用先进先出规则')
  await page.route('**/pages/2', (route) => route.abort(), { times: 1 })
  const submit = materials.getByRole('button', { name: '保存补录' })
  await submit.click()
  await expect(materials.getByRole('alert')).toContainText('尚未保存')
  await expect(input).toHaveValue('队列采用先进先出规则')
  await submit.press('Enter')
  await expect(materials).toContainText('全部已解析')
  await expect(input).toHaveCount(0)
  await expect(materials.getByRole('alert')).toHaveCount(0)
})

test('follow up inline and withdraw the citation as soon as its page is excluded', async ({
  page,
  request,
  space,
}, info) => {
  const passage = '循环队列长度为 (rear - front + N) mod N。'
  await request.post('/api/spaces/' + space + '/documents', {
    data: { name: '个人笔记', text: '长度公式\n' + passage + '\n尾注' },
  })
  await page.goto('/?space=' + space)
  const question = page.getByRole('textbox', { name: '追问资料' })
  await expect(question).toBeVisible()
  await question.fill('rear')
  await question.press('Enter')
  const citation = page.getByRole('region', { name: '资料原文证据' })
  await expect(citation).toContainText('个人笔记 · 第 1 页')
  await expect(citation.locator('mark')).toHaveText(passage)
  if (page.viewportSize()!.width === 360) {
    const formula = citation.locator('mark')
    await expect(formula).toHaveCSS('overflow-x', 'auto')
    await formula.focus()
    await expect(formula).toBeFocused()
  }
  await citation.getByText('查看整页').click()
  await expect(citation.getByText('尾注', { exact: false })).toBeVisible()
  await page.screenshot({ path: info.outputPath('citation.png') })
  await page.getByRole('button', { name: /个人笔记/ }).click()
  await page.getByLabel('排除第 1 页').check()
  await page.getByRole('button', { name: '保存范围' }).click()
  await expect(citation).toHaveCount(0)
  await expect(page.getByText('已排除第 1 页')).toBeVisible()
  await question.press('Enter')
  await expect(page.getByText('当前资料无法确认', { exact: false })).toBeVisible()
  await expect(page.locator('mark')).toHaveCount(0)
  expect(await page.getByRole('main').evaluate((main) => main.scrollWidth <= main.clientWidth)).toBe(true)
})

test('cancel or confirm permanent removal of the selected document and space', async ({
  page,
  request,
  space,
}) => {
  await request.post('/api/spaces/' + space + '/documents', {
    data: { name: '私人讲义', text: '尾指针位置' },
  })
  await page.goto('/?space=' + space)
  await page.getByRole('button', { name: /私人讲义/ }).click()
  const remove = page.getByRole('button', { name: '删除资料', exact: true })
  await expect(remove).toBeVisible()
  await remove.click()
  await page.getByRole('button', { name: '取消删除' }).click()
  await expect(page.getByText('私人讲义')).toBeVisible()
  await remove.press('Enter')
  await page.getByRole('button', { name: '永久删除资料' }).press('Enter')
  await expect(page.getByText('私人讲义')).toHaveCount(0)
  await expect(page.getByLabel('追问资料')).toHaveCount(0)
  await page.getByRole('button', { name: '删除空间', exact: true }).click()
  await expect(page.getByText(/资料测试.*循环队列.*无法撤销/)).toBeVisible()
  await page.getByRole('button', { name: '永久删除空间' }).click()
  await expect(page.getByRole('banner')).toContainText('408')
  await page.goto('/?space=' + space)
  await expect(page.getByRole('alert')).toContainText('学习空间不存在')
})

test('an empty catalog still offers creation after the last space was deleted', async ({ page, request }) => {
  await page.route('**/api/spaces', (route) => route.fulfill({ json: [] }), { times: 1 })
  await page.goto('/')
  await expect(page.getByLabel('学科名称')).toBeVisible()
  await page.getByLabel('学科名称').fill('新空间')
  await page.getByLabel('当前章节').fill('开篇')
  const created = page.waitForResponse(
    (response) => response.url().endsWith('/api/spaces') && response.status() === 201,
  )
  await page.getByRole('button', { name: '创建并进入' }).click()
  const { id } = await (await created).json()
  try {
    await expect(page.getByRole('banner')).toContainText('新空间')
    await expect(page.getByRole('region', { name: '学习资料' })).toBeVisible()
  } finally {
    await request.delete('/api/spaces/' + id)
  }
})
