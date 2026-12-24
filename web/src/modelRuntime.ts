import type { AskUser, TutorHistory } from './api'
import type { Models, Destination } from './providers'
import { digest } from './study'
import { searchApi, searchPayload } from './webSearch'
import { omitPromptCacheKey } from '../../verafolio/chat.json'
import { ModelRequestError } from './modelHttp'
import { AskBatch, askUser } from './askUser'

export type Confirmation = Output & { token: string; confirm: true; signal: AbortSignal; backups: number[]; images?: string[] }
export type Output = {
  progress: (text: string) => void; answer: (text: string) => void
  onAsk?: (card: AskUser, draft: boolean) => void
  onModel?: (model: string) => void
}

type Message = { role: string; content: string; reasoning_content?: string }
type Target = Destination & { send: (body: object) => Promise<Response> }
const omitCacheKey = new RegExp('^' + omitPromptCacheKey + '$')
const failures = new Map<string, { count: number; until: number }>()

export function runtimeText(zh: string, en: string) {
  return document.documentElement.lang === 'en-US' ? en : zh
}

export function estimate(value: unknown) {
  return Math.ceil(new TextEncoder().encode(JSON.stringify(value)).length / 3)
}

function streamText(response: string, partial: boolean) {
  if (!response.includes('<')) return response
  // A reasoning tag can span multiple stream frames.
  if (partial) {
    const last = response.lastIndexOf('<')
    const tail = response.slice(last).replace(/\s/g, '').toLowerCase()
    if ('<thinking>'.startsWith(tail) || '</thinking>'.startsWith(tail) || /^<\/?think(?:ing)?\b[^>]*$/.test(tail))
      response = response.slice(0, last)
  }
  return response.replace(/<\s*think(?:ing)?\b[^>]*>.*?(?:<\/\s*think(?:ing)?\s*>|$)/gis, '')
}

// A closing tag can retract earlier frames only after they have been joined.
export function visibleText(response: string) {
  return streamText(response, false).split(/<\/\s*think(?:ing)?\s*>/i).at(-1)!
}

export function compact(history: TutorHistory[], query: string, response: string) {
  const clean = visibleText(response).trim()
  if (!clean) return history
  const recent = history.slice(-6)
  recent.push({ role: 'user', content: query }, { role: 'assistant', content: [...clean].slice(0, 4000).join('') })
  while (recent.length > 2 && estimate(recent) > 6000) recent.splice(0, 2)
  return recent
}

async function* frames(response: Response) {
  if (response.headers.get('Content-Type')?.startsWith('application/json')) {
    const { choices, usage } = await response.json()
    if (choices.length !== 1 || !choices[0].message) throw new TypeError('Invalid model response')
    yield { choices: [{ delta: choices[0].message, finish_reason: choices[0].finish_reason }], usage }
    return
  }
  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader()
  let pending = ''
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) throw new TypeError('Interrupted model stream')
      const lines = (pending + value).split(/\r?\n/)
      pending = lines.pop()!
      if (pending.length > 262144) throw new TypeError('Oversized frame')
      for (const line of lines) {
        if (!line.startsWith('data:')) continue
        const data = line.slice(5).trim()
        if (data === '[DONE]') return
        yield JSON.parse(data)
      }
    }
  } finally {
    await reader.cancel()
    reader.releaseLock()
  }
}

function metrics(usage: any, first: number, duration: number) {
  const values = [usage.prompt_tokens, usage.completion_tokens,
    usage.prompt_cache_hit_tokens ?? usage.prompt_tokens_details?.cached_tokens ?? 0,
    usage.completion_tokens_details?.reasoning_tokens ?? 0, Math.round(first), Math.round(duration)]
  return values
}

export async function generate(targets: Target[], messages: Message[], recovery: Models['recovery'],
  confirmation: Partial<Output> & { signal: AbortSignal; webSearch?: boolean; images?: string[] }, check: () => Promise<void>) {
  const { progress, answer, signal, onAsk, images } = confirmation
  const outbound = messages.map((message, index) => {
    if (!images?.length || index !== messages.length - 1) return message
    return { role: message.role, content: [
      { type: 'text', text: message.content },
      ...images.map(url => ({ type: 'image_url', image_url: { url } })),
    ] }
  })
  const tools = onAsk ? [askUser] : undefined
  const prompt_cache_key = await digest([messages[0], tools])
  for (const { provider, model, send } of targets) {
    const id = JSON.stringify([provider, model])
    const prior = failures.get(id)
    if (prior && prior.until > Date.now()) continue
    confirmation.onModel?.(model)
    const cache_control = { type: 'ephemeral' }
    const cache = model.startsWith('anthropic/') ? {
      messages: [{ role: 'system', content: [{ type: 'text', text: messages[0].content, cache_control }] },
        ...outbound.slice(1)],
      tools: tools?.map(tool => ({ ...tool, cache_control })),
    } : { messages: outbound.slice(), tools, ...(!omitCacheKey.test(new URL(provider).hostname) && { prompt_cache_key }) }
    const search = searchPayload(provider, model, cache.tools ?? [], !!confirmation.webSearch)
    let started = false, corrected = false, recovered = false, max_tokens = 4096, result = '', length = 0
    for (let attempt = 0; attempt < 3; attempt++) {
      await check()
      signal.throwIfAborted()
      const start = performance.now()
      let first: number | undefined, usage, finish: string | null = null
      const reply: Message = { role: 'assistant', content: '' }
      const batch = new AskBatch()
      let visible = ''
      function publish(partial: boolean) {
        const next = streamText(reply.content, partial)
        const delta = next.slice(visible.length)
        if (delta) answer?.(delta)
        visible = next
      }
      try {
        const limit = searchApi(provider, model) === 'ark' ||
          provider === 'https://api.openai.com/v1' && /^(?:gpt-5|o[1-9])/.test(model)
          ? { max_completion_tokens: max_tokens } : { max_tokens }
        const response = await send({ model, ...cache, ...search, stream: true, ...limit,
          stream_options: { include_usage: true } })
        for await (const frame of frames(response)) {
          signal.throwIfAborted()
          if (frame.usage) {
            usage = frame.usage
            if (usage.completion_tokens > 0) started = true
          }
          if (!Array.isArray(frame.choices) || frame.choices.length > 1) throw new TypeError('Invalid choices')
          if (!frame.choices.length) continue
          if (finish !== null) throw new TypeError('Model output after finish')
          const { delta, finish_reason } = frame.choices[0]
          if (finish_reason) finish = finish_reason
          if (delta.tool_calls != null || delta.reasoning_content || delta.content || finish === 'tool_calls') {
            started = true
            first ??= performance.now() - start
          }
          if (delta.tool_calls != null) {
            if (!onAsk) throw new TypeError('Unexpected tool call')
            batch.append(delta.tool_calls, onAsk)
          }
          if (delta.reasoning_content) {
            if (typeof delta.reasoning_content !== 'string') throw new TypeError('Invalid reasoning')
            reply.reasoning_content = (reply.reasoning_content ?? '') + delta.reasoning_content
          }
          if (delta.content) {
            if (typeof delta.content !== 'string' || length + delta.content.length > 16384)
              throw new TypeError('Invalid model output')
            length += delta.content.length
            reply.content += delta.content
            publish(true)
          }
        }
        if (!started) throw new TypeError('Empty response')
        publish(false)
        result += visible
      } catch (error) {
        signal.throwIfAborted()
        if (started || !(error instanceof TypeError || error instanceof SyntaxError)) throw error
        // A rejected image or incompatible option does not make the provider unavailable.
        if (error instanceof ModelRequestError && [400, 413, 415, 422].includes(error.status)) break
        const count = prior?.count ?? 0
        failures.set(id, { count: count + 1, until: Date.now() + [60, 300, 900][Math.min(2, count)] * 1000 })
        break
      }
      if (usage) {
        const values = metrics(usage, first ?? 0, performance.now() - start)
        const { localRequest } = await import('./localVault')
        await localRequest('/usage','POST', values)
      }
      if (batch.calls.size) {
        const cards = batch.finish(finish)
        if (cards) {
          await check()
          signal.throwIfAborted()
          for (const card of cards) {
            onAsk!(card, false)
            result += JSON.stringify(card.questions)
          }
          failures.delete(id)
          return result
        }
        if (corrected || attempt === 2) throw new TypeError('Missing tool fields')
        corrected = true
        cache.messages.push({ role: 'user', content: 'Supply questions and every required ask_user field. Retry once.' })
        continue
      }
      const hasAnswer = visibleText(visible).trim()
      if ((!finish || finish === 'stop') && hasAnswer) {
        await check()
        failures.delete(id)
        return result
      }
      if (finish !== 'length' || attempt === 2) throw new TypeError('Incomplete model response')
      if (hasAnswer) {
        progress?.(runtimeText('正文已截断，正在用同一模型续写…', 'Continuing with the same model…'))
        cache.messages.push(reply, { role: 'user', content: 'Continue without repeating.' })
      } else if (reply.reasoning_content || reply.content.trim() || usage?.completion_tokens_details?.reasoning_tokens) {
        if (recovered || recovery === 'stop')
          throw new Error(runtimeText('推理已耗尽输出额度，未生成正文。', 'Reasoning used all output tokens. No answer was generated.'))
        recovered = true
        progress?.(runtimeText('推理已耗尽输出额度，正在重试…', 'Reasoning used all output tokens. Retrying…'))
        if (recovery === 'increase_output_budget') max_tokens *= 2
        else cache.messages.push({ role: 'user', content: 'Answer directly. Keep reasoning short.' })
      } else throw new TypeError('Empty model response')
    }
  }
  throw new TypeError('No eligible model')
}
