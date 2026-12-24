import { dashscopeCatalog } from '../../verafolio/chat.json'
import { modelFetch } from './modelHttp'

const maxModels = 2000
const workspace = new RegExp('^' + dashscopeCatalog + '$')

export async function fetchModels(endpoint: string, secret: string, signal: AbortSignal): Promise<string[]> {
  const claude = endpoint === 'https://api.anthropic.com/v1'
  const gemini = endpoint === 'https://generativelanguage.googleapis.com/v1beta/openai'
  const headers = new Headers({ Accept: 'application/json' })
  if (claude) {
    if (!secret) throw new TypeError('Missing Claude API key')
    headers.set('x-api-key', secret)
    headers.set('anthropic-version', '2023-06-01')
  } else if (secret) headers.set('Authorization', 'Bearer ' + secret)

  const url = new URL(endpoint + '/models')
  const dashscope = ['https://dashscope.aliyuncs.com/compatible-mode/v1', 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1'].includes(endpoint)
  let page = workspace.test(endpoint) ? 1 : 0
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(10_000)])
  const ids = new Set<string>()
  const cursors = new Set<string>()
  for (;;) {
    if (page) {
      url.pathname = '/api/v1/models'
      url.search = '?page_no=' + page + '&page_size=50'
    }
    const response = await modelFetch(url, { headers, signal: deadline })
    if (dashscope && !page && !ids.size && [404, 405].includes(response.status)) {
      page = 1
      continue
    }
    if (!response.ok) throw new TypeError('Model list request failed')
    const body = await response.json()
    if (!body || typeof body !== 'object' || body.error != null || body.success === false)
      throw new TypeError('Invalid model list')
    const native = gemini && !('data' in body)
    const rows = page ? body.output?.models : native ? body.models : body.data
    if (!Array.isArray(rows)) throw new TypeError('Invalid model list')
    for (const row of rows) {
      let id = page ? row?.model : native ? row?.name : row?.id
      if (typeof id !== 'string') throw new TypeError('Invalid model ID')
      if (gemini && id.startsWith('models/')) id = id.slice(7)
      if (!/^[^\s\x00-\x1f\x7f-\x9f\ud800-\udfff]{1,200}$/u.test(id)) throw new TypeError('Invalid model ID')
      ids.add(id)
      if (ids.size === maxModels) return [...ids]
    }
    if (page) {
      const { page_no, page_size, total } = body.output
      if (page_no !== page || !Number.isSafeInteger(page_size) || page_size < 1 || !Number.isSafeInteger(total) || total < 0)
        throw new TypeError('Invalid pagination')
      if (page * page_size >= total) return [...ids]
      if (!rows.length || page >= 100) throw new TypeError('Invalid pagination')
      page++
      continue
    }
    if ('has_more' in body && typeof body.has_more !== 'boolean') throw new TypeError('Invalid pagination')
    const token = gemini && body.nextPageToken != null && body.nextPageToken !== ''
    if (!token && !body.has_more) return [...ids]
    const cursor = token ? body.nextPageToken : body.last_id
    if (typeof cursor !== 'string' || !cursor || cursor.length > 4096 || cursors.has(cursor) || cursors.size >= 100)
      throw new TypeError('Invalid pagination')
    cursors.add(cursor)
    // Only carry the cursor forward. Provider-supplied URLs never receive credentials.
    const key = token ? 'pageToken' : claude ? 'after_id' : 'after'
    url.search = new URLSearchParams({ [key]: cursor }).toString()
  }
}
