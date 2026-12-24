import type { Card, Citation } from './api'
import { fingerprint, type Heading } from './study'
import type { Language } from './language'

export type Episode = { language: Language; quotes: (Omit<Heading, 'title'> & { quote: string })[] }
export type Line = { speaker: 'A' | 'B'; text: string; citation: Citation; start: number }

function evidence(text: string) {
  const positions: number[] = []
  let key = ''
  const body = Array.from(text.replace(/^[ \t]*\d{1,4}[ \t]*$/gm, match => ' '.repeat(match.length)))
  body.forEach((char, i) => {
    if (/[\s\-\u00ad\u2010\u2011]/u.test(char)) return
    const folded = char.toUpperCase().toLowerCase()
    for (let j = 0; j < folded.length; j++) positions.push(i)
    key += folded
  })
  return { key, positions }
}

export async function podcast(space: string, cards: Card[], { quotes, language }: Episode) {
  if (!quotes.length || quotes.length > 8) throw new Error('请选择 1 到 8 个小节。')
  const lines: Line[] = []
  for (const item of quotes) {
    const source = cards.find(({ citation: c }) =>
      c && (c.document_id ?? space) === item.document_id && c.page === item.unit_index)?.citation
    if (!source || await fingerprint(source) !== item.fingerprint) throw new Error('请重新核对出处。')
    const text = source.page_text
    const { key } = evidence(item.quote)
    if (!key || Array.from(item.quote).length > 500) throw new Error('请缩短或检查引文。')
    let start = text.indexOf(item.quote)
    let passage = item.quote
    if (start < 0) {
      const body = evidence(text)
      const pos = body.key.indexOf(key)
      if (pos < 0) throw new Error('引文与原文不符。')
      start = body.positions[pos]
      passage = Array.from(text).slice(start, body.positions[pos + key.length - 1] + 1).join('')
      if (Array.from(passage).length > 1000) throw new Error('请缩短引文。')
    } else start = Array.from(text.slice(0, start)).length
    const citation = { ...source, passage }
    const en = language === 'en-US'
    const location = citation.label && citation.label !== 'Page ' + item.unit_index ? citation.label :
      en ? 'Page ' + item.unit_index : '第 ' + item.unit_index + ' 页'
    const label = citation.document + ' · ' + location
    let prompt
    if (!lines.length) prompt = en ? 'What should we remember from ' + label + '?' : '读到《' + label + '》，哪句话值得记住？'
    else if (lines.length + 2 === quotes.length * 2)
      prompt = en ? 'Which line from ' + label + ' wraps up our review?' : '最后，能用《' + label + '》中的哪句话来收尾？'
    else if (lines.length % 4) prompt = en ? 'What does ' + label + ' add?' : '对照《' + label + '》，还有什么补充？'
    else prompt = en ? 'How does ' + label + ' put it?' : '接着听听《' + label + '》里是怎么说的？'
    lines.push({ speaker: 'A', text: prompt, citation, start }, { speaker: 'B', text: passage, citation, start })
  }
  return lines
}
