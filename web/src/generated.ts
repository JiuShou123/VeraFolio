import type { Card, QuizScope } from './api'
import type { Workspace } from './localVault'
import { digest } from './study'

export async function generateQuiz(space: Workspace, cards: Card[], scope: QuizScope) {
  const { count, chapters, topics } = scope
  const active = Object.values(space.session.coverage).flat()
  if (!Number.isInteger(count) || count < 1 || count > 30 || !chapters.length || !topics.length ||
    chapters.some(c => !active.includes(c)) || space.session.sprint) throw new Error('请核对章节范围与题数。')
  const documents = new Map(space.documents.filter(d => chapters.includes(d.chapter)).map(d => [d.id, d]))
  const pages = cards.filter(c => documents.has(c.citation!.document_id!))
  const tags = (c: Card) => c.topics!.length ? c.topics! : [documents.get(c.citation!.document_id!)!.chapter]
  if (topics.some(t => !pages.some(c => tags(c).includes(t)))) throw new Error('请核对考点范围。')
  const ids = space.questions.filter(q => q.verification_status === 'user_confirmed' && topics.includes(q.topic) &&
    pages.some(c => c.citation!.document_id === q.citation.document_id && c.citation!.page === q.citation.page &&
      tags(c).includes(q.topic))).slice(0, count).map(q => q.id)
  for (const card of pages) {
    const matches = tags(card).filter(t => topics.includes(t))
    if (!matches.length) continue
    const citation = card.citation!
    for (const [line] of citation.page_text.matchAll(/[^\s。！？!?][^\n。！？!?]*?(?=[。！？!?]|\.(?:\s|$)|$)/gmu)) {
      if (ids.length === count) return ids
      const chars = Array.from(line)
      if (chars.length < 2) continue
      const topic = matches[ids.length % matches.length]
      const key = await digest([citation.document_id, citation.page, line, topic, scope.output_language])
      const id = 'generated-' + key
      if (ids.includes(id)) continue
      ids.push(id)
      if (space.questions.some(q => q.id === id)) continue
      const seed = parseInt(key.slice(0, 2), 16)
      const arithmetic = /^(\d{1,8}\s*[-+*]\s*\d{1,8})\s*=\s*(-?\d{1,16})$/.exec(line)
      const first = chars.slice(0, chars.length / 2).join('')
      const last = chars.slice(chars.length / 2).join('')
      const proposal = seed % 2 ? first : last
      const prompt = arithmetic ? arithmetic[1] + ' = ?' : scope.output_language === 'en-US'
        ? 'Does “' + proposal + '” immediately follow “' + first + '”?'
        : '原文中「' + first + '」之后紧接的是「' + proposal + '」吗？'
      const options = arithmetic ? [0,1,2,3].map(i => String(BigInt(arithmetic[2]) + BigInt(i - seed % 4))) : ['√', '×']
      const answer = arithmetic ? 'ABCD'[seed % 4] : proposal === last ? '√' : '×'
      space.questions.push({ id, topic, prompt, options, answer, verification_status: 'unverified',
        explanation: line, citation: { ...citation, passage: line } })
    }
  }
  if (ids.length !== count) throw new Error('范围内只有 ' + ids.length + ' 道题，请减少题数或扩大范围。')
  return ids
}
