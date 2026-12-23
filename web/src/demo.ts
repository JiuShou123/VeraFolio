import data from '../../verafolio/curated.json' with { type: 'json' }
import type { Attempt, Card, Citation, ConventionConflict, Question, Workbench } from './api'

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

function sourced<T extends { citation: { page: number; paragraph: number } }>({ citation, ...item }: T) {
  const { page, paragraph } = citation
  const lines = data.pages[page - 1]
  const passage = lines[paragraph - 1]
  if (!passage) throw new Error('演示讲义缺少引用的段落')
  return { ...item, citation: { document: data.document, page, page_text: lines.join('\n'), passage } }
}

const { subject, chapter, coverage, estimates, steps, diagram, tail } = data
const cards = data.cards.map(sourced) as Card[]
const questions = [...data.questions, ...data.variants].map(sourced) as LocalQuestion[]
export const demo: Pick<Workbench, 'subject' | 'chapter' | 'coverage'> & {
  estimates: Record<string, number>
  questions: LocalQuestion[]
} = { subject, chapter, coverage, estimates, questions }

const replacements = new Map(Object.entries(tail.questions))
export const rearTopics = new Set(questions.filter(q => replacements.has(q.id)).map(q => q.topic))

export function lesson(conflict: ConventionConflict | null) {
  if (!conflict || conflict.active === 'next_slot') return { cards, steps, diagram, questions }
  const switched = questions.map(q => {
    const replacement = replacements.get(q.id)
    if (!replacement) return q
    if (!conflict.active) return { ...q, prompt: q.prompt.replace('指向下一写入位', '的约定待确认') }
    const index = q.options.indexOf(replacement.answer)
    if (index < 0 || index !== q.options.lastIndexOf(replacement.answer))
      throw new Error('演示题答案未对应唯一选项 ' + q.id)
    const prompt = 'prompt' in replacement ? replacement.prompt : q.prompt.replace('指向下一写入位', '指向队尾元素')
    return { ...q, ...replacement, prompt, citation: conflict.tail, answer: 'ABCD'[index] }
  })
  if (!conflict.active) return { cards, steps, diagram, questions: switched }
  return {
    cards: [cards[0], ...tail.cards.map((card, i) => ({ ...cards[i + 1], ...card, citation: conflict.tail }))],
    steps: [steps[0], ...tail.steps],
    diagram: tail.diagram,
    questions: switched,
  }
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
