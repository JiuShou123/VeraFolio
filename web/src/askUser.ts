import type { AskUser, AskUserQuestion } from './api'

const label = { type: 'string', minLength: 1, maxLength: 200, pattern: '\\S' }
const fields = {
  id: label, prompt: { ...label, maxLength: 500 },
  options: { type: 'array', maxItems: 8, uniqueItems: true, items: label },
  multi_select: { type: 'boolean' }, allow_free_text: { type: 'boolean' },
}
const question = { type: 'object', additionalProperties: false, required: Object.keys(fields), properties: fields }
const questions = { type: 'array', items: question, minItems: 1, maxItems: 4 }
export const askUser = { type: 'function', function: {
  name: 'ask_user', description: 'Ask for clarification only when necessary. Use distinct question ids and options.',
  parameters: { type: 'object', additionalProperties: false, required: ['questions'], properties: { questions } },
} }

function text(value: unknown, max = label.maxLength): value is string {
  return typeof value === 'string' && !!value.trim() && [...value].length <= max
}

export function toolArgGuard(args: unknown): AskUserQuestion[] | null {
  if (!args || typeof args !== 'object' || Array.isArray(args) || Object.keys(args).some(k => k !== 'questions'))
    throw new TypeError('Invalid ask_user arguments')
  if (!('questions' in args)) return null
  const list = args.questions
  if (!Array.isArray(list) || list.length < questions.minItems || list.length > questions.maxItems)
    throw new TypeError('Invalid question count')
  let missing = false
  for (const q of list) {
    if (!q || typeof q !== 'object' || Array.isArray(q) || Object.keys(q).some(k => !question.required.includes(k)))
      throw new TypeError('Invalid question')
    if (question.required.some(k => !Object.hasOwn(q, k))) missing = true
    if ('id' in q && !text(q.id) || 'prompt' in q && !text(q.prompt, fields.prompt.maxLength) ||
      'options' in q && (!Array.isArray(q.options) || q.options.length > fields.options.maxItems ||
        !q.options.every((s: unknown) => text(s)) || new Set(q.options).size !== q.options.length ||
        !q.options.length && q.allow_free_text === false) ||
      'multi_select' in q && typeof q.multi_select !== 'boolean' ||
      'allow_free_text' in q && typeof q.allow_free_text !== 'boolean')
      throw new TypeError('Invalid question fields')
  }
  if (missing) return null
  if (new Set(list.map(q => q.id)).size !== list.length) throw new TypeError('Duplicate question')
  return list
}

// Preview only whole question objects. Dispatch always validates the original JSON.
function previewQuestions(args: string) {
  const prefix = /^\s*\{\s*"questions"\s*:\s*\[\s*/.exec(args)
  if (!prefix) return []
  let rest = args.slice(prefix[0].length)
  const items = []
  while (items.length < questions.maxItems) {
    const item = /^(\{(?:[^{}"]|"(?:[^"\\]|\\.)*")*\})\s*(,?)\s*/.exec(rest)
    if (!item) break
    items.push(JSON.parse(item[1]))
    if (!item[2]) break
    rest = rest.slice(item[0].length)
  }
  return items.length ? toolArgGuard({ questions: items }) : []
}

type Call = { id: string; name: string; args: string }
export class AskBatch {
  calls = new Map<number, Call>()

  append(parts: any[], notify: (card: AskUser, draft: boolean) => void) {
    if (!Array.isArray(parts)) throw new TypeError('Invalid tool call')
    for (const part of parts) {
      const { index, id, type, function: fn } = part
      const call = this.calls.get(index) ?? { id: '', name: '', args: '' }
      if (!Number.isInteger(index) || index < 0 || index > 3 || type != null && type !== 'function' ||
        id != null && (!text(id) || call.id && call.id !== id) ||
        fn.name != null && typeof fn.name !== 'string' || fn.arguments !== undefined && typeof fn.arguments !== 'string')
        throw new TypeError('Invalid tool delta')
      if (id) call.id = id
      if (fn.name) call.name += fn.name
      if (fn.arguments) call.args += fn.arguments
      if (call.args.length > 16384 || !'ask_user'.startsWith(call.name)) throw new TypeError('Invalid tool')
      this.calls.set(index, call)
      if (!call.id || call.name !== 'ask_user') continue
      try {
        const list = previewQuestions(call.args)
        notify({ call_id: call.id, questions: list ?? [] }, true)
      } catch (error) {
        if (!(error instanceof SyntaxError)) throw error
        notify({ call_id: call.id, questions: [] }, true)
      }
    }
  }

  finish(reason: string | null) {
    const calls = Array.from(this.calls.values())
    if (reason !== 'tool_calls' || calls.some(c => !c.id || c.name !== 'ask_user') ||
      new Set(calls.map(c => c.id)).size !== calls.length) throw new TypeError('Incomplete tool calls')
    const cards: AskUser[] = []
    for (const call of calls) {
      let args: unknown
      try {
        args = JSON.parse(call.args)
      } catch (error) {
        if (!(error instanceof SyntaxError)) throw error
        throw new TypeError('Invalid tool arguments')
      }
      const list = toolArgGuard(args)
      if (list) cards.push({ call_id: call.id, questions: list })
    }
    return cards.length === calls.length ? cards : null
  }
}
