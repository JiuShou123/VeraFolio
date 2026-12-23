import { expect, test } from '@playwright/test'
import type { BatchResult, Space, Workbench } from '../src/api'

test('LocalVault isolates identically named documents, excludes pages and purges one space', async ({ page }) => {
  await page.goto('/')
  const ids = await page.evaluate(async () => {
    const module = '/src/localVault.ts'
    const { localRequest } = await import(module) as typeof import('../src/localVault')
    const ids: string[] = []
    for (const subject of ['甲', '乙']) {
      const { id } = await localRequest<Space>('', 'POST', { subject, chapter: '记忆' })
      ids.push(id)
      const path = '/' + id + '/documents'
      const doc = await localRequest<{ id: string }>(path, 'POST', { name: '讲义', text: subject + ' 的提取练习。\n\n禁用段落' })
      await localRequest(path + '/' + doc.id, 'PATCH', { excluded_pages: [2] })
      const quiz = await localRequest<Workbench>('/' + id, 'PATCH', { study_mode: 'direct_test' })
      await localRequest('/' + id + '/submissions', 'POST', { ...quiz.draft, sheet: '?', confirm_submission: true })
      const retry = await localRequest<Workbench>('/' + id, 'PATCH', { restart_batch: quiz.draft!.batch_token })
      await localRequest('/' + id + '/draft', 'PUT', { ...retry.draft, sheet: '跳' })
      await localRequest('/' + id, 'PATCH', { study_mode: 'learn_then_test' })
    }
    return ids
  })
  await page.reload()
  const result = await page.evaluate(async ([left, right]) => {
    const module = '/src/localVault.ts'
    const { localRequest } = await import(module) as typeof import('../src/localVault')
    const read = (id: string) => localRequest<Workbench>('/' + id, 'GET')
    const before = (await read(left)).cards.map(card => card.body)
    await localRequest('/' + left, 'DELETE')
    const gone = await read(left).then(() => false, (error: Error) => error.message)
    const sibling = await read(right)
    const remaining = sibling.cards.map(card => card.body)
    const quiz = await localRequest<Workbench>('/' + right, 'PATCH', { study_mode: 'direct_test' })
    return { before, gone, remaining, attempts: sibling.personal_history.length, sheet: quiz.draft!.sheet }
  }, ids)
  expect(result).toEqual({ before: ['甲 的提取练习。'], gone: '学习空间不存在', remaining: ['乙 的提取练习。'], attempts: 1, sheet: '跳' })
})

test('a dispute suspends a result across reloads and correction replays the original attempt once', async ({ page }) => {
  await page.goto('/')
  const state = await page.evaluate(async () => {
    const module = '/src/localVault.ts'
    const { localRequest } = await import(module) as typeof import('../src/localVault')
    const [demo] = await localRequest<Space[]>('', 'GET')
    const path = '/' + demo.id
    const quiz = await localRequest<Workbench>(path, 'PATCH', { study_mode: 'direct_test' })
    const body = { ...quiz.draft, sheet: 'B,B,D,C,B', confirm_submission: true }
    const result = await localRequest<BatchResult>(path + '/submissions', 'POST', body)
    const retry = await localRequest<BatchResult>(path + '/submissions', 'POST', body)
    const item = { question_id: quiz.questions[0].id, batch_token: quiz.draft!.batch_token }
    await localRequest(path, 'PATCH', { ...item, disputed: true })
    return { path, item, counts: result.summary.counts, previous: retry.previous }
  })
  expect(state.counts).toEqual({ right: 4, wrong: 1 })
  expect(state.previous).toEqual([])
  await page.reload()
  const replay = await page.evaluate(async ({ path, item }) => {
    const module = '/src/localVault.ts'
    const { localRequest } = await import(module) as typeof import('../src/localVault')
    const paused = await localRequest<Workbench>(path, 'GET')
    const fixed = await localRequest<Workbench>(path, 'PATCH', { ...item, disputed: false, corrected_answer: 'B' })
    const retry = await localRequest<Workbench>(path, 'PATCH', { restart_batch: item.batch_token })
    const again = await localRequest<BatchResult>(path + '/submissions', 'POST',
      { ...retry.draft, sheet: 'B,B,D,C,B', confirm_submission: true })
    return { paused: paused.result!.summary.mastery, counts: fixed.result!.summary.counts,
      excluded: paused.result!.feedback[0]!.correct, corrections: again.feedback[0]!.corrections,
      original: fixed.result!.attempts[0].correct, corrected: fixed.result!.feedback[0]!.correct }
  }, state)
  expect(replay.paused['栈的先进后出']).toBe('conflict_suspended')
  expect(replay.counts).toEqual({ right: 5 })
  expect(replay.original).toBe(false)
  expect(replay.corrected).toBe(true)
  expect(replay.excluded).toBeNull()
  expect(replay.corrections).toEqual(['A', 'B'])
})

test('excluding a source preserves unrelated draft slots and retires a paused retest', async ({ page }) => {
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const module = '/src/localVault.ts'
    const { localRequest } = await import(module) as typeof import('../src/localVault')
    const { id } = await localRequest<Space>('', 'POST', { subject: '化学', chapter: '元素' })
    const path = '/' + id
    const source = await localRequest<{ id: string }>(path + '/documents', 'POST', {
      name: '周期表', text: '氢的符号为 H。\n\n氦的符号为 He。',
    })
    const change = (study_mode: string) => localRequest<Workbench>(path, 'PATCH', { study_mode })
    const original = await change('direct_test')
    await localRequest(path + '/draft', 'PUT', { ...original.draft, sheet: '?,√' })
    await change('practice_one_by_one')
    await change('learn_then_test')
    const doc = path + '/documents/' + source.id
    await localRequest(doc, 'PATCH', { excluded_pages: [1] })
    const updated = await change('direct_test')
    const hits = await localRequest(path + '/search', 'POST', { query: '氢' })
    await localRequest(doc, 'DELETE')
    const empty = await localRequest<Workbench>(path, 'GET')
    return {
      sheet: updated.draft!.sheet, same: updated.questions[0].id === original.questions[1].id,
      pending: updated.pending_retests, hits, count: empty.cards.length, draft: empty.draft,
    }
  })
  expect(result).toEqual({ sheet: '√', same: true, pending: [], hits: [], count: 0, draft: null })
})

test('manual keys, pre-submission help and stale edits cannot create independent evidence', async ({ page }) => {
  await page.goto('/')
  const outcome = await page.evaluate(async () => {
    const module = '/src/localVault.ts'
    const { localRequest } = await import(module) as typeof import('../src/localVault')
    const { id } = await localRequest<Space>('', 'POST', { subject: '声学', chapter: '振动' })
    const path = '/' + id
    const doc = await localRequest<{ id: string }>(path + '/documents', 'POST', { name: '乐理', text: '频率越高，音调越高。' })
    await localRequest(path + '/questions', 'POST', { document_id: doc.id, page: 1, topic: '振动', prompt: '频率越高音调越高',
      options: ['√', '×'], answer: '√', confirm: true })
    const quiz = await localRequest<Workbench>(path, 'PATCH', { study_mode: 'direct_test' })
    const item = { batch_token: quiz.draft!.batch_token, question_id: quiz.questions[0].id }
    await localRequest(path, 'PATCH', { ...item, doubt: '复习原文' })
    const aided = await localRequest<Workbench>(path, 'PATCH', { ...item, confirm_aid: true })
    const sheet = aided.assistance[item.question_id].answer + ',√'
    await localRequest(path + '/draft', 'PUT', { ...quiz.draft, sheet })
    const stale = await localRequest(path + '/draft', 'PUT', { ...quiz.draft, sheet: '?,?' }).then(() => false, () => true)
    const result = await localRequest<BatchResult>(path + '/submissions', 'POST', { ...quiz.draft, sheet, confirm_submission: true })
    return { stale, doubts: result.doubts[item.question_id], evidence: result.summary.evidence, counts: result.summary.counts }
  })
  expect(outcome).toEqual({ stale: true, doubts: ['复习原文'], evidence: {}, counts: { right: 2 } })
})
