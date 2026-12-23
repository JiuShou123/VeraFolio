import type { Card, Citation } from './api'
import type { LocalQuestion } from './demo'
import type { Workspace } from './localVault'
import { digest, fingerprint, studySummary } from './study'

export type Note = {
  guid: string; track: 'definition' | 'formula' | 'selection' | 'mistake'
  front: string; back: string; citation: Citation
}

export async function deck(space: Workspace, cards: Card[], questions: Map<string, LocalQuestion>,
  mistakes: Record<string, string>) {
  const sourceId = (c: Citation) => (c.document_id ?? space.id) + ':' + c.page
  const sources = new Map(cards.map(c => [sourceId(c.citation!), c]))
  const notes: Note[] = []
  async function add(track: Note['track'], key: string, front: string, back: string, citation: Citation) {
    const guid = (await digest([space.id, track, key])).slice(0, 20)
    notes.push({ guid, track, front, back, citation })
  }
  const { sections } = await studySummary(space, cards)
  for (const section of sections) {
    for (const { kind, text } of section.blocks) {
      if (kind === 'definition' || kind === 'formula')
        await add(kind, section.id, section.title, text, { ...section.citation!, passage: text })
    }
  }
  for (const row of space.flashcards) {
    const card = sources.get(row.document_id + ':' + row.unit_index)
    if (!card || await fingerprint(card.citation!) !== row.fingerprint) continue
    const text = row.field === 'source' ? card.citation!.page_text : card[row.field]
    if (Array.from(text).slice(row.start).join('').startsWith(row.quote))
      await add('selection', row.id, row.front, row.back, { ...card.citation!, passage: row.quote })
  }
  for (const id of Object.keys(mistakes)) {
    const q = questions.get(id)!
    const card = sources.get(sourceId(q.citation))
    if (!card || await fingerprint(card.citation!) !== await fingerprint(q.citation)) continue
    const keys = q.options.length === 2 ? '√×' : 'ABCD'
    const front = q.prompt + q.options.map((v, i) => '\n' + keys[i] + ' · ' + v).join('')
    await add('mistake', id, front, q.answer + ' · ' + q.explanation, q.citation)
  }
  return notes
}
