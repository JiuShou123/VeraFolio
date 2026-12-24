import { expect, test, type Page } from '@playwright/test'
import type { BatchResult, Space, Workbench } from '../src/api'
import type { StudySummary } from '../src/study'
import { chooseStudyMode, openPane, openSettings, openStudyActions } from './nav'

async function notes(page: Page, text: string) {
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await openStudyActions(page)
  await button('新建空间').click()
  await page.getByLabel('学科名称').fill('Systems')
  await page.getByLabel('当前章节').fill('Recovery')
  await button('创建并进入').click()
  await expect(page.getByRole('heading', { name: 'Recovery' })).toBeVisible()
  await openPane(page, '资料与目录')
  await page.getByRole('button', { name: '导入资料' }).click()
  await button('粘贴文字').click()
  await page.getByLabel('资料名称').fill('Study notes')
  await page.getByLabel('资料正文').fill(text)
  await button('导入文字').click()
  await expect(page.getByText('已导入，请核对学习范围。')).toBeVisible()
  return button
}

async function english(page: Page) {
  await openSettings(page)
  await page.getByLabel('界面语言').selectOption('en-US')
  await page.keyboard.press('Escape')
  await openPane(page, 'Study')
}

test('switching the interface preserves the exact recall claim, draft and source', async ({ page }) => {
  const source = 'Record the last backup date.'
  const button = await notes(page, source)
  await chooseStudyMode(page, '直接测')
  const question = page.getByRole('article').getByRole('group').filter({ has: page.getByRole('radio') })
  const legend = question.locator('legend')
  await expect(legend).toHaveText(/^1\. Study notes · 第 1 页 · 这段原文以「(Record the last|backup date)」结尾吗？$/)
  const claim = await legend.innerText()
  const id = await question.getAttribute('id')
  expect(id).toMatch(/:1:suffix$/)
  const key = claim.includes('「backup date」') ? '√' : '×'
  await question.getByRole('radio', { name: key }).check()
  await expect(page.getByRole('navigation', { name: '测验题号' })).toContainText('已保存')
  await english(page)
  await expect(question).toHaveAttribute('id', id!)
  await expect(legend).toHaveText(claim)
  await expect(question.getByRole('radio', { name: key })).toBeChecked()
  await expect(page.getByLabel('Batch answers')).toHaveValue(key)
  await button('Submit quiz').click()
  await expect(page.getByRole('region', { name: 'Submission summary' })).toContainText('Correct 1')
  await openPane(page, 'Study')
  const review = page.getByRole('article', { name: 'Study area' })
  await expect(review).toContainText(claim.slice(3))
  await expect(review).toContainText(source)
  await expect(review).toContainText('Answer key ' + key)
})

test('direct and retest claims use one exact prose passage without fenced diagrams or code', async ({ page }) => {
  await page.goto('/')
  const passage = 'Record the last backup date.'
  const first = '# Recovery\n~~~html\n<style>p { color: red }</style>\n~~~\n' + passage
  const body = [
    first, '## Diagram\n```verafolio-svg\n<svg><title>Chart</title></svg>\n```',
    '````md\n```openmind-html\n<button>Reset</button>\n```\n````',
    '# Title alone', 'Store the copy separately.', '```js\nconst n = 1',
    '<style>\n.panel { color: blue }\n</style>\n<svg><title>Chart</title></svg>',
    '# Field notes\n![Photo](https://example.org/photo.jpg)\n- Keep a second copy.',
    '# 操作\n在讲义或辅导回答中用以下代码块嵌入图示。原文与外发预览仍保留源码。',
  ].join('\f')
  const result = await page.evaluate(async body => {
    const { localRequest } = await import('../src/localVault.ts')
    const { id } = await localRequest<Space>('', 'POST', { subject: 'Systems', chapter: 'Recovery' })
    const root = '/' + id
    const change = (action: import('../src/api').Action) => localRequest<Workbench>(root, 'PATCH', action)
    await localRequest(root + '/documents/stream', 'POST', { file: new File([body], 'Notes.md'), stage: async () => {} })
    const { questions, draft } = await change({ study_mode: 'direct_test' })
    const grade = await localRequest<BatchResult>(root + '/submissions', 'POST', {
      ...draft, sheet: questions.map(() => '√').join(','), confirm_submission: true,
    })
    const card = (await change({ practice: grade.attempts[0].topic, round_token: draft!.batch_token })).practice!
    const retest = (await change({ practice_token: card.batch_token, response: '√' })).practice!
    return { questions, direct: grade.feedback[0], retest }
  }, body)
  expect(result.questions.map(q => q.id)).toEqual([
    expect.stringMatching(/:1:suffix$/), expect.stringMatching(/:5:suffix$/), expect.stringMatching(/:8:suffix$/),
    expect.stringMatching(/:9:suffix$/),
  ])
  expect(result.questions[2].prompt).toMatch(/正文片段以「(Keep a|second copy)」结尾吗？$/)
  expect(result.questions[3].prompt).toMatch(/正文片段以「(在讲义或辅导回答中用以下代码块嵌入图示|原文与外发预览仍保留源码)」结尾吗？$/)
  const prompt = result.questions[0].prompt
  expect(prompt).toMatch(/正文片段以「(Record the last|backup date)」结尾吗？$/)
  expect(result.retest.prompt).toMatch(/正文片段以「(Record the last|backup date)」开头吗？$/)
  expect(result.direct?.correct).toBe(prompt.includes('「backup date」'))
  expect(result.retest.feedback?.correct).toBe(result.retest.prompt.includes('「Record the last」'))
  for (const grade of [result.direct, result.retest.feedback]) {
    expect(grade?.citation).toMatchObject({ page: 1, page_text: first, passage })
    expect(grade?.explanation).toBe(passage)
  }
})

test('custom quizzes and summaries skip raw markup without moving citations', async ({ page }) => {
  await page.goto('/')
  const run = <T>(path: string, method: string, body?: object) => page.evaluate(async args => {
    const { localRequest } = await import('../src/localVault.ts')
    return localRequest<T>(args.path, args.method, args.body)
  }, { path, method, body })
  const root = '/' + (await run<Space>('', 'POST', { subject: 'Systems', chapter: 'Recovery' })).id
  const raw = '<style>\n.panel { color: blue }\n</style>\n<svg><title>Chart</title></svg>'
  const sentence = '备份应保存在异地。', formula = '公式 $0 < x < 5$。'
  const widget = '```verafolio-html\n<style>p{color:red}</style><button>Reset</button>\n```'
  const body = "# 🧭 Recovery\r\n<ScRiPt type='module'>\r\nconst hidden = 19\r\n</script>\r\n" +
    '<svg><title>Hidden 3</title></svg>' + sentence + '<style>.bad{}</style>' + formula + '\r\n' + widget
  const doc = await run<{ id: string }>(root + '/documents', 'POST', { name: 'Guide.md', text: raw + '\f' + body })
  const path = root + '/documents/' + doc.id
  const request = { chapters: ['Recovery'], topics: ['Recovery'], count: 1, output_language: 'zh-CN' }
  await run(path, 'PATCH', { excluded_pages: [2] })
  await expect(run(root, 'PATCH', { generate_quiz: request })).rejects.toThrow(/只有 0 道题/)
  await run(path, 'PATCH', { excluded_pages: [] })
  const study = root + '/study'
  const { outline } = await run<StudySummary>(study, 'GET')
  const { sections: [first, second] } = await run<StudySummary>(study, 'PUT', { outline })
  expect(first.blocks).toEqual([])
  expect(second.citation?.page_text).toBe(body)
  const start = (text: string) => Array.from(body.slice(0, body.indexOf(text))).length
  expect(second.blocks).toEqual([
    { kind: 'excerpt', start: start(sentence), text: sentence },
    { kind: 'formula', start: start(formula), text: formula },
    { kind: 'widget', start: start(widget), text: widget },
  ])
  const quote = { document_id: doc.id, unit_index: 2, fingerprint: second.fingerprint, quote: sentence }
  const lines = await run<import('../src/podcast').Line[]>(study + '/podcast', 'POST', { language: 'en-US', quotes: [quote] })
  expect(lines[1]).toMatchObject({ text: sentence, start: start(sentence), citation: { passage: sentence } })
  const { draft } = await run<Workbench>(root, 'PATCH', { generate_quiz: { ...request, count: 2 } })
  const grade = await run<BatchResult>(root + '/submissions', 'POST', { ...draft, sheet: '√,√', confirm_submission: true })
  expect(grade.feedback.map(f => f?.citation.passage)).toEqual([sentence.slice(0, -1), formula.slice(0, -1)])
})

test('source practice leaves diagram-only pages readable and asks for a complete phrase from prose', async ({ page }) => {
  await page.goto('/')
  await openPane(page, '资料与目录')
  const materials = page.getByRole('region', { name: '学习资料' })
  const text = '# Diagram\n\n```verafolio-html\n<label>Size<input type="range"></label><button type="reset">Reset</button>\n```' +
    '\n\n# Backups\n\nRecord the last backup date.'
  await materials.locator('input[data-import]').setInputFiles({
    name: 'Recovery.md', mimeType: 'text/markdown', buffer: Buffer.from(text),
  })
  await materials.getByRole('button', { name: /Recovery.md/ }).click()
  const start = materials.getByRole('button', { name: '直接测验', exact: true })
  await start.click()
  const article = page.getByRole('article', { name: '学习区' })
  await expect(article).toContainText('本页没有可用于练习的正文。')
  await expect(article.getByLabel('补全原文')).toHaveCount(0)
  await expect(article.getByRole('heading', { name: /Diagram/ })).toBeVisible()
  await expect(article.locator('iframe[title="Interactive HTML"]')).toBeVisible()
  await article.getByRole('button', { name: '返回本章' }).click()
  await openPane(page, '资料与目录')
  await materials.getByLabel('阅读起点').selectOption('2')
  await start.click()
  await expect(article).toContainText('Record the last ____')
  await expect(article).not.toContainText('backup date')
  await article.getByLabel('补全原文').fill('backup date')
  await article.getByRole('button', { name: '核对答案' }).click()
  await expect(article).toContainText('与原文一致。')
  await expect(article).toContainText('Record the last backup date.')
})

test('a repeated or single word has a checkable count and punctuation is skipped', async ({ page }) => {
  await page.goto('/')
  const { claims, results } = await page.evaluate(async () => {
    const path = '/src/localVault.ts'
    const { localRequest } = await import(path) as typeof import('../src/localVault')
    const { id } = await localRequest<Space>('', 'POST', { subject: 'Sound', chapter: 'Notes' })
    const root = '/' + id
    await localRequest(root + '/documents', 'POST', { name: 'Speech', text: 'Echo.\n\n!!!，……\n\ngo go go.' })
    const { questions, draft } = await localRequest<Workbench>(root, 'PATCH', { study_mode: 'direct_test' })
    const result = await localRequest<BatchResult>(root + '/submissions', 'POST', {
      ...draft, sheet: questions.map(() => '√').join(','), confirm_submission: true,
    })
    return { claims: questions.map(q => q.prompt), results: result.feedback.map(f => f!.correct) }
  })
  expect(claims).toEqual([
    expect.stringMatching(/^Speech · 第 1 页 · 「Echo」在这段原文中出现了 [12] 次吗？$/),
    expect.stringMatching(/^Speech · 第 3 页 · 「go」在这段原文中出现了 [34] 次吗？$/),
  ])
  expect(results).toEqual([claims[0].includes(' 1 次'), claims[1].includes(' 3 次')])
})
