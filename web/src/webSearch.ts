import { search } from '../../verafolio/chat.json'

const services = search.map(rule => ({
  api: rule.api,
  endpoint: new RegExp('^' + rule.endpoint + '/*$'),
  model: new RegExp('^' + rule.model + '$', 'i'),
}))

export function searchApi(endpoint: string, model: string) {
  return services.find(rule => rule.endpoint.test(endpoint.trim()) && rule.model.test(model.trim()))?.api
}

export function webSearchAvailable(endpoint: string, model: string) {
  return !!searchApi(endpoint, model)
}

export function searchPayload(endpoint: string, model: string, tools: object[], enabled: boolean) {
  const api = searchApi(endpoint, model)
  if (enabled && !api) throw new Error('Web search unavailable')
  if (api === 'dashscope') return { enable_search: enabled }
  if (api === 'zhipu') return { tools: [...tools, { type: 'web_search', web_search: { enable: enabled } }] }
  if (enabled && api === 'deepseek') return { tools: [...tools, { type: 'deepseek_web_search' }] }
  if (enabled && api === 'ark') return { web_search_options: {} }
  if (api === 'openrouter') {
    // An :online suffix implicitly activates the same plugin, even without a tools field.
    return { model: model.replace(/:online\b/g, ''), ...(enabled && { plugins: [{ id: 'web' }] }) }
  }
  return {}
}
