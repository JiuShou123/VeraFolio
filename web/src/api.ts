export type Space = { id: string; subject: string; chapter: string }
export type Citation = { document: string; page: number; page_text: string; passage: string }
export type Card = {
  topic: string
  title: string
  body: string
  formula: string
  comparison?: string[][]
  citation: Citation
}
type Question = { id: string; prompt: string; options: string[] }
export type Action =
  { position: number } | { confirm_walkthrough: true } | { study_mode: Workbench['study_mode'] }
export type Workbench = Space & {
  study_mode: 'learn_then_test' | 'direct_test'
  coverage: Record<string, string[]>
  position: number
  cards: Card[]
  questions: Question[]
}

export async function request<T>(path: string, method = 'GET', body?: object): Promise<T> {
  const response = await fetch('/api/spaces' + path, {
    method,
    headers: body && !(body instanceof FormData) ? { 'Content-Type': 'application/json' } : undefined,
    body: body instanceof FormData ? body : JSON.stringify(body),
  })
  if (!response.ok) {
    const detail = (await response.json().catch(() => null))?.detail
    if (typeof detail === 'string') throw new Error(detail)
    throw new Error(response.status === 422 ? '请检查填写内容。' : '无法打开学习空间，请检查连接后重试。')
  }
  if (response.status === 204) return undefined as T
  return response.json()
}
