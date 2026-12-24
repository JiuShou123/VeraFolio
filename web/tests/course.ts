import data from '../../tests/curated.json' with { type: 'json' }
import type { Card, ConventionConflict } from '../src/api'

import type { LocalQuestion } from '../src/convention'
function sourced<T extends { citation: { page: number; paragraph: number } }>({ citation, ...item }: T) {
  const { page, paragraph } = citation
  const lines = data.pages[page - 1]
  const passage = lines[paragraph - 1]
  if (!passage) throw new Error('演示讲义缺少引用的段落')
  return { ...item, citation: { document: data.document, page, page_text: lines.join('\n'), passage } }
}

const { steps, diagram, tail } = data
const cards = data.cards.map(sourced) as Card[]
const questions = [...data.questions, ...data.variants].map(sourced) as LocalQuestion[]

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
