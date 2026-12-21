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
    headers: body && { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!response.ok) throw new Error('无法打开学习空间，请检查连接后重试。')
  return response.json()
}
