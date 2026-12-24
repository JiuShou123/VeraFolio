import { expect, test } from '@playwright/test'
import type { Action, SourceDocument, Space, Workbench } from '../src/api'

test('LocalVault uses the same chapters for reading and quizzing while keeping earlier attempts', async ({ page }) => {
  await page.goto('/')
  const state = await page.evaluate(async path => {
    const { localRequest } = await import(path) as typeof import('../src/localVault')
    const { id } = await localRequest<Space>('', 'POST', { subject: 'Ocean', chapter: 'Tides' })
    const url = '/' + id
    const change = (action: Action) => localRequest<Workbench>(url, 'PATCH', action)
    const chapters = (...Ocean: string[]) => change({ coverage: { Ocean } })
    const add = (name: string) => localRequest<SourceDocument>(url + '/documents', 'POST', { name, text: name })
    await add('High tide')
    const waves = await add('Wave speed')
    await localRequest(url + '/documents/' + waves.id, 'PATCH', { chapter: 'Waves', topics: ['Speed'], excluded_pages: [] })
    const first = await localRequest<Workbench>(url, 'GET')
    const direct = await change({ study_mode: 'direct_test' })
    const submit = (quiz: Workbench) => localRequest(url + '/submissions', 'POST',
      { ...quiz.draft, sheet: quiz.questions.map(() => '?').join(','), confirm_submission: true })
    await submit(direct)
    await change({ study_mode: 'learn_then_test' })
    const both = await chapters('Tides', 'Waves')
    await change({ position: 1 })
    const quiz = await change({ confirm_walkthrough: true })
    const pending = await chapters('Tides').then(() => 'changed', (e: Error) => e.message)
    await submit(quiz)
    await change({ study_mode: 'learn_then_test' })
    const narrowed = await chapters('Tides')
    const blocked = await change({ quiz_document: waves.id }).then(() => 'started', (e: Error) => e.message)
    const current = await change({ confirm_walkthrough: true })
    return {
      first: first.cards.map(c => c.body), both: both.cards.map(c => c.body),
      narrowed: narrowed.cards[narrowed.position].body, chapters: both.available_chapters,
      history: narrowed.personal_history.map(a => a.feedback?.citation?.document),
      counts: [direct, quiz, current].map(q => q.questions.length), pending, blocked,
    }
  }, '/src/localVault.ts')
  expect(state).toEqual({
    first: ['High tide'], both: ['High tide', 'Wave speed'], narrowed: 'High tide', chapters: ['Tides', 'Waves'],
    history: ['High tide', 'High tide', 'Wave speed'], counts: [1, 2, 1],
    pending: '请先交卷，再移除本轮测验涉及的章节。', blocked: '请先将该资料所在章节加入学习范围。',
  })
})

test('LocalVault generates a question only from the selected mind map node', async ({ page }) => {
  await page.goto('/')
  const state = await page.evaluate(async path => {
    const { localRequest } = await import(path) as typeof import('../src/localVault')
    const { id } = await localRequest<Space>('', 'POST', { subject: 'Science', chapter: 'Ocean' })
    const url = '/' + id
    const file = new File(['<map><node TEXT="Ocean"><node TEXT="Tides"/><node TEXT="Waves"/></node></map>'], 'ocean.mm')
    const doc = await localRequest<SourceDocument>(url + '/documents/stream', 'POST', { file, stage: async () => {} })
    const generate = () => localRequest<Workbench>(url, 'PATCH', {
      generate_quiz: { chapters: ['Ocean'], topics: ['Ocean / Waves'], count: 1, output_language: 'en-US' },
    })
    const quiz = await generate()
    const result = await localRequest<import('../src/api').BatchResult>(url + '/submissions', 'POST',
      { ...quiz.draft, sheet: '√', confirm_submission: true })
    await localRequest(url + '/documents/' + doc.id, 'PATCH', { excluded_pages: [3] })
    const excluded = await generate().then(() => 'started', (e: Error) => e.message)
    return { citation: result.feedback[0]?.citation, excluded }
  }, '/src/localVault.ts')
  expect(state).toMatchObject({
    citation: { page: 3, page_text: 'Ocean / Waves' }, excluded: '请核对考点范围。',
  })
})

test('a synced scope change preserves a draft started offline', async ({ page, browser }) => {
  const path = '/src/localVault.ts'
  await page.goto('/')
  const peer = await browser.newPage()
  await peer.goto(page.url())
  const initial = await page.evaluate(async path => {
    const { localRequest } = await import(path)
    const { id } = await localRequest('', 'POST', { subject: 'Ocean', chapter: 'Tides' })
    const url = '/' + id
    const doc = await localRequest(url + '/documents', 'POST', { name: 'Waves', text: 'Wave speed' })
    await localRequest(url + '/documents/' + doc.id, 'PATCH', { chapter: 'Waves', topics: ['Speed'], excluded_pages: [] })
    await localRequest(url, 'PATCH', { coverage: { Ocean: ['Tides', 'Waves'] } })
    return { path, url, archive: await localRequest('/sync', 'GET') }
  }, path)
  const draft = await peer.evaluate(async ({ path, url, archive }) => {
    const { localRequest } = await import(path)
    await localRequest('/sync', 'PUT', archive)
    const quiz = await localRequest(url, 'PATCH', { study_mode: 'direct_test' })
    return localRequest(url + '/draft', 'PUT', { ...quiz.draft, sheet: '√' })
  }, initial)
  const update = await page.evaluate(async ({ path, url }) => {
    const { localRequest } = await import(path)
    await localRequest(url, 'PATCH', { coverage: { Ocean: ['Tides'] } })
    return localRequest('/sync', 'GET')
  }, initial)
  const result = await peer.evaluate(async ({ path, url, update }) => {
    const { localRequest } = await import(path)
    await localRequest('/sync', 'PUT', update)
    return localRequest(url, 'GET')
  }, { path, url: initial.url, update })
  expect(result).toMatchObject({ draft, coverage: { Ocean: ['Tides'] }, available_chapters: [] })
  await expect(peer.evaluate(async ({ path, url, draft }) => {
    const { localRequest } = await import(path)
    await localRequest(url + '/submissions', 'POST', { ...draft, confirm_submission: true })
    return localRequest(url, 'PATCH', { restart_batch: draft.batch_token })
  }, { path, url: initial.url, draft })).rejects.toThrow('请先将该资料所在章节加入学习范围。')
  await peer.close()
})
