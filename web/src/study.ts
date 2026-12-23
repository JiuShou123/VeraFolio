import type { Card, Citation } from './api'

type Unit = { document_id: string; unit_index: number; fingerprint: string }
export type Anchor = Unit & { quote: string; start: number; field: 'source' | 'body' | 'formula' }
type Turn = Anchor & { id: string; query: string; answer: string; model: boolean }
type Flashcard = Anchor & { id: string; front: string; back: string }
export type Thread = { turns: Turn[]; saved: boolean }
export type StudyRecords = { threads: Turn[]; flashcards: Flashcard[]; summaries: Section[] }
export type SelectionPreview = {
  playbook: string
  provider: string; model: string; quote: string; query: string; output_language: 'zh-CN' | 'en-US'; token: string
}
export type SelectionRequest = {
  anchor: Anchor; query?: string; flashcard?: boolean; output_language: 'zh-CN' | 'en-US'
  preview?: boolean; consent?: SelectionPreview
}

export async function digest(value: unknown) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(value)))
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('')
}

export function fingerprint(citation: Citation) {
  return digest([citation.page_text, citation.label, citation.figure_hashes])
}

export type Heading = Unit & { title: string }
type Section = Heading & { id: string; position: number }
type Block = { kind: 'definition' | 'convention' | 'formula' | 'pitfall' | 'excerpt' | 'widget'; start: number; text: string }
export type StudySummary = {
  outline: Heading[]
  sections: (Section & { stale: boolean; citation: Citation | null; blocks: Block[] })[]
}

function blocks(body: string) {
  const found = new Map<Block['kind'], Block>()
  const rules: [Block['kind'], RegExp][] = [
    ['pitfall', /注意|边界|不能|仅当|误区|例外|pitfall|except|must not|boundary/i],
    ['convention', /约定|规定|记作|指向|convention|denote|notation/i],
    ['formula', /公式|[=≠≤≥$∑∫]|\\[\[(]|formula/i],
    ['definition', /定义|是指|称为|definition|defined as|\bis\b/i],
  ]
  for (const match of body.matchAll(/^(```(?:verafolio|openmind)-)\w+.*?^```[ \t]*$|\S[^\n]*?(?:[。！？!?]|\.(?=\s)|$)/gmsu)) {
    const text = match[0]
    const kind = match[1] ? 'widget' : rules.find(([, pattern]) => pattern.test(text))?.[0] ?? 'excerpt'
    if (!found.has(kind)) found.set(kind, { kind, text, start: Array.from(body.slice(0, match.index)).length })
  }
  return Array.from(found.values())
}

function unitId({ document_id, unit_index }: Pick<Unit, 'document_id' | 'unit_index'>) {
  return document_id + ':' + unit_index
}

export async function studySummary(space: StudyRecords & { id: string }, cards: Card[],
  change?: { outline: Heading[] } | { id: string }): Promise<StudySummary> {
  const sources = new Map<string, Citation>()
  for (const { citation } of cards) {
    if (citation) sources.set((citation.document_id ?? space.id) + ':' + citation.page, citation)
  }
  const outline = await Promise.all(Array.from(sources.values(), async source => ({
    document_id: source.document_id ?? space.id, unit_index: source.page, fingerprint: await fingerprint(source),
    title: Array.from(source.document + ' · ' + (source.label ?? 'Page ' + source.page)).slice(0, 160).join(''),
  })))
  const current = new Map(outline.map(item => [unitId(item), item]))
  if (change && 'outline' in change) {
    if (!change.outline.length || new Set(change.outline.map(unitId)).size !== change.outline.length)
      throw new Error('请保留至少一个小节，且不要重复。')
    space.summaries = change.outline.map((item, position) => {
      const id = unitId(item)
      const active = current.get(id)
      if (!active || !sameUnit(item, active) || !item.title.trim() || item.title.length > 160)
        throw new Error('请重新核对资料大纲。')
      return { ...active, id, position, title: item.title.trim() }
    })
  } else if (change) {
    const saved = space.summaries.find(s => s.id === change.id)
    if (!saved) throw new Error('章节已移除。')
    const active = current.get(change.id)
    if (active) saved.fingerprint = active.fingerprint
    else space.summaries = space.summaries.filter(s => s !== saved)
  }
  const sections = [...space.summaries].sort((a, b) => a.position - b.position || a.id.localeCompare(b.id)).map(row => {
    const active = current.get(row.id)
    const citation = active && sameUnit(active, row) ? sources.get(row.id)! : null
    return { ...row, stale: !citation, citation, blocks: citation ? blocks(citation.page_text) : [] }
  })
  return { outline, sections }
}

function sameUnit(a: Unit, b: Unit) {
  return a.document_id === b.document_id && a.unit_index === b.unit_index && a.fingerprint === b.fingerprint
}

export async function selection(space: StudyRecords & { id: string }, cards: Card[], change: SelectionRequest, reply?: string) {
  const { anchor, query, flashcard } = change
  const { quote, start, field } = anchor
  const card = cards.find(c => {
    const source = c.citation!
    const text = field === 'source' ? source.page_text : c[field]
    return (source.document_id ?? space.id) === anchor.document_id && source.page === anchor.unit_index &&
      Array.from(text).slice(start, start + Array.from(quote).length).join('') === quote
  })
  if (!card || !quote.trim() || !Number.isInteger(start) || start < 0 || await fingerprint(card.citation!) !== anchor.fingerprint)
    throw new Error('原文已变化，请重新选择。')
  const matches = (row: Anchor) => sameUnit(anchor, row) && row.start === start && row.field === field && row.quote === quote
  const text = card.citation!.page_text
  if (reply) {
    space.threads.push({ ...anchor, id: crypto.randomUUID(), query: query!, answer: reply, model: true })
  } else if (query !== undefined && !change.preview && !change.consent) {
    if (!query.trim() || query.length > 500) throw new Error('请输入选段疑问。')
    const terms = new Set(query.toLowerCase().match(/[a-z0-9]+|\p{Script=Han}/gu))
    const lines = Array.from(text.matchAll(/\S.*?(?:[。！？!?]|\.(?=\s)|$)/gmu), match => ({
      line: match[0], score: Array.from(terms).filter(term => match[0].toLowerCase().includes(term)).length,
      distance: Math.abs(match.index - start),
    }))
    const answer = lines.sort((a, b) => b.score - a.score || a.distance - b.distance)[0].line
    space.threads.push({ ...anchor, id: crypto.randomUUID(), query, answer, model: false })
  }
  if (flashcard && !space.flashcards.some(matches)) {
    const chars = Array.from(field === 'source' ? text : card[field])
    const front = chars.slice(Math.max(0, start - 48), start).join('') + ' […] ' +
      chars.slice(start + Array.from(quote).length, start + Array.from(quote).length + 48).join('')
    space.flashcards.push({ ...anchor, id: await digest(anchor), front, back: quote })
  }
  return { turns: space.threads.filter(matches), saved: space.flashcards.some(matches) }
}
