import { expect, test } from '@playwright/test'

test('LocalVault refreshes visible linked files by hash and keeps document identity on edits', async ({ page }) => {
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const { localRequest } = await import('../src/localVault.ts')
    const { id } = await localRequest<{ id: string }>('', 'POST', { subject: 'Science', chapter: 'Oceans' })
    const root = '/' + id
    const docs = root + '/documents'
    async function refresh(files: Record<string, string>) {
      const entries = await Promise.all(Object.entries(files).map(async ([path, text]) => {
        const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
        return { path, hash: Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('') }
      }))
      const { changes, removed } = await localRequest<{
        changes: { path: string; id: string; hash: string }[]; removed: string[]
      }>(root + '/folder', 'POST', { entries })
      for (const link of changes) {
        const file = new File([files[link.path]], link.path.split('/').at(-1)!)
        await localRequest(docs + '/stream', 'POST', { file, stage: async () => {}, link })
      }
      for (const doc of removed) await localRequest(docs + '/' + doc, 'DELETE')
      return { changes: changes.length, removed: removed.length,
        docs: await localRequest<import('../src/api').SourceDocument[]>(docs, 'GET') }
    }
    const initial = { 'a/lecture.md': 'Tide', 'b/lecture.md': 'Moon', '.obsidian/a.md': 'hidden',
      '.secret.md': 'secret', 'tmp.txt': 'ignore', 'sub/.log/b.pdf': 'private' }
    const first = await refresh(initial)
    const unchanged = await refresh(initial)
    const changed = await refresh({ 'a/lecture.md': 'Ocean', 'c.md': 'Wind' })
    const read = (doc: string) => localRequest<import('../src/api').Citation>(docs + '/' + doc + '/pages/1', 'GET')
    const text = (await read(first.docs[0].id)).page_text
    const archive = await localRequest<import('../src/syncVault').Archive>('/sync', 'GET')
    const changes = archive.events.filter(e => e.entity_kind === 'documents' && e.entity_id === first.docs[0].id)
    const originals = changes.map(e => atob(archive.blobs[e.blob_hashes[0]]))
    const pathsLeaked = JSON.stringify(archive.events).includes('/lecture.md')
    const restored = await refresh(initial)
    return { first, unchanged, changed, restored, text, originals, pathsLeaked,
      stale: await read(first.docs[1].id).then(() => true, () => false) }
  })
  expect(result.first.changes).toBe(2)
  expect(result.unchanged).toEqual({ ...result.first, changes: 0 })
  expect(result.changed).toMatchObject({ changes: 2, removed: 1 })
  expect(result.changed.docs).toHaveLength(2)
  expect(result.text).toBe('Ocean')
  expect(result.originals).toEqual(['Tide', 'Ocean'])
  expect(result.pathsLeaked).toBe(false)
  expect(result.restored.docs[1].id).not.toBe(result.first.docs[1].id)
  expect(result.stale).toBe(false)
})
