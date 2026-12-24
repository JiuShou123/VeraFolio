import type { Attempt, Citation, ConventionConflict, Question } from './api'

export type LocalQuestion = Question & {
  topic: string
  verification_status: Attempt['verification_status']
  answer: string
  explanation: string
  citation: Citation
  variant?: boolean
  hints?: string[]
  diagram_type?: 'circular_queue' | 'reserved_slot'
}

// Match KnowledgeVault's explicit definitions only, excluding negations and questions.
const rear = /(?<![a-z])rear\s*(?:指针\s*)?(?:指向|表示|指的是|为|[:：→])\s*(?:((?:队?尾(?:\s*元素)?的?\s*)?(?:(?:下一(?:个|次)?|下次)(?:可?写入|插入)?的?(?:空位|位置|位|空格)|后一(?:个位置|位)))|(?:队?尾(?:\s*元素)?|最后一个元素))[ \t]*(?:[。.；;]|(?=[，,、）)\n\r]|$))/gi

export function convention(passages: Citation[], active: ConventionConflict['active']): ConventionConflict | null {
  const sources: Partial<Pick<ConventionConflict, 'tail' | 'next_slot'>> = {}
  for (const source of passages) {
    for (const match of source.page_text.matchAll(rear)) {
      const key = match[1] ? 'next_slot' : 'tail'
      if (sources[key]) continue
      const end = match.index + match[0].length
      const prefix = source.page_text.slice(0, match.index)
      const start = 1 + Math.max(...[...'。.；;！？\r\n'].map(mark => prefix.lastIndexOf(mark)))
      sources[key] = { ...source, passage: source.page_text.slice(start, end).trim() }
      const { tail, next_slot } = sources
      if (tail && next_slot) return { tail, next_slot, active }
    }
  }
  return null
}

export function permits(conflict: ConventionConflict, passage: string) {
  if (!/rear/i.test(passage)) return true
  const definitions = new Set(Array.from(passage.matchAll(rear), match => match[1] ? 'next_slot' : 'tail'))
  return conflict.active !== null && definitions.size === 1 && definitions.has(conflict.active)
}
