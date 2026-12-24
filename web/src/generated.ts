import type { Card, QuizScope } from './api'
import type { Workspace } from './localVault'
import { digest, fingerprint, sourceSpans } from './study'

const number = /(?<![a-zA-Z0-9_.])[-+]?\d+(?:,\d{3})*(?:\.\d+)?/

function* quizLines(body: string) {
  const other: string[] = []
  for (const { role, text } of sourceSpans(body)) {
    if (role !== 'text') continue
    const line = text.replace(/[。！？!?.]+$/, '').trim()
    if (Array.from(line).length < 2 || !/[\p{L}\p{N}]/u.test(line)) continue
    if (line.includes('=')) {
      for (const prior of other) yield { line: prior, quantity: null }
      other.length = 0
      yield { line, quantity: null }
      continue
    }
    const quantity = /[$`]|\\[\[(]/.test(line) ? null : number.exec(line)
    if (quantity && /\p{L}/u.test(line)) yield { line, quantity }
    else other.push(line)
  }
  for (const line of other) yield { line, quantity: null }
}

function recall(line: string, quantity: RegExpExecArray | null, seed: number, english: boolean) {
  let blank: string, term: string, proposal: string
  if (quantity) {
    term = quantity[0]
    const end = quantity.index + term.length
    const clause = line.slice(end).split(/[，；;]|,(?!\d)/, 1)[0]
    blank = line.slice(0, quantity.index) + '____' + clause
    const rest = line.slice(end + clause.length)
    const alternative = Array.from(rest.matchAll(new RegExp(number, 'g')), m => m[0]).find(n => n !== term)
    proposal = seed % 2 && alternative ? alternative : term
  } else {
    const phrase = /(?:是指|称为|等于|指向|表示|嵌入|是|为|公式|[：:，；/]|\s)\s*(\S.{1,47})$/u.exec(line)
    if (!phrase) return { prompt: english ? `Does the source mention “${line}”?` : `原文提到了「${line}」吗？`, answer: '√' }
    proposal = term = phrase[1]
    blank = line.slice(0, -term.length) + '____'
  }
  const prompt = english ? `According to the source, does “${proposal}” fill the blank in “${blank}”?`
    : `按原文，「${blank}」的空格应填「${proposal}」吗？`
  return { prompt, answer: proposal === term ? '√' : '×' }
}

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
    if (ids.length === count) return ids
    const matches = tags(card).filter(t => topics.includes(t))
    if (!matches.length) continue
    const citation = card.citation!
    const version = await fingerprint(citation)
    for (const { line, quantity } of quizLines(citation.page_text)) {
      if (ids.length === count) return ids
      const topic = matches[ids.length % matches.length]
      const arithmetic = /^(\d{1,8}\s*[-+*]\s*\d{1,8})\s*=\s*(-?\d{1,16})$/.exec(line)
      const identity = [citation.document_id, citation.page, line]
      const key = await digest([arithmetic ? 'arithmetic' : 'recall', ...identity, version, topic, scope.output_language])
      const id = 'generated-' + key
      if (ids.includes(id)) continue
      ids.push(id)
      if (space.questions.some(q => q.id === id)) continue
      // Preserve arithmetic option order even when the source revision changes.
      const order = arithmetic ? await digest([...identity, topic, scope.output_language]) : key
      const seed = parseInt(order.slice(0, 2), 16)
      const { prompt, answer } = arithmetic ? { prompt: arithmetic[1] + ' = ?', answer: 'ABCD'[seed % 4] }
        : recall(line, quantity, seed, scope.output_language === 'en-US')
      const options = arithmetic ? [0,1,2,3].map(i => String(BigInt(arithmetic[2]) + BigInt(i - seed % 4))) : ['√', '×']
      space.questions.push({ id, topic, prompt, options, answer, verification_status: 'unverified',
        explanation: line, citation: { ...citation, passage: line } })
    }
  }
  if (ids.length !== count) throw new Error('范围内只有 ' + ids.length + ' 道题，请减少题数或扩大范围。')
  return ids
}
