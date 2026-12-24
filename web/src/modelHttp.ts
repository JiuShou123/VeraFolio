import { isTauri } from '@tauri-apps/api/core'

export class ModelRequestError extends TypeError {
  constructor(readonly status: number) {
    super('Provider request failed: ' + status)
  }
}

export async function modelFetch(url: URL, init: { headers: Headers; signal: AbortSignal; method?: string; body?: string }) {
  if (isTauri()) {
    const http = await import('@tauri-apps/plugin-http')
    try {
      return await http.fetch(url, { ...init, maxRedirections: 0 })
    } catch (error) {
      init.signal.throwIfAborted()
      if (typeof error === 'string') throw new TypeError('Provider connection failed')
      throw error
    }
  }
  if (url.origin === 'https://api.anthropic.com') init.headers.set('anthropic-dangerous-direct-browser-access', 'true')
  return fetch(url, { ...init, cache: 'no-store', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer' })
}
