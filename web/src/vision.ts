import OCR from './ocr.worker.js?worker'
import type { Citation } from './api'
import { digest } from './syncVault'
import { visualPractice, type VisualCard } from './ledger'

export async function checkedImage(hash: string, image: string) {
  if (!/^data:image\/(png|jpeg|webp|gif|bmp);base64,/.test(image) ||
    await digest(Uint8Array.from(atob(image.split(',')[1]), c => c.charCodeAt(0))) !== hash)
    throw new Error('插图校验失败，请重新导入。')
  return image
}

export async function recognize(sources: string[], signal: AbortSignal) {
  return navigator.locks.request('verafolio-ocr', { signal }, async () => {
    signal.throwIfAborted()
    const worker = new OCR()
    try {
      return await new Promise<string>((resolve, reject) => {
        signal.addEventListener('abort', () => reject(signal.reason), { once: true })
        worker.onerror = event => reject(new Error(event.message))
        worker.onmessage = ({ data }) => data.error ? reject(new Error(data.error)) : resolve(data.text)
        worker.postMessage(sources)
      })
    } finally {
      worker.terminate()
    }
  })
}

export type VisualAnswer = { card: VisualCard; claim: string; choice: string; batch: string }

export async function visualQuestion(citation: Citation, read: (hash: string) => Promise<string>, response?: VisualAnswer) {
  const hashes = citation.figure_hashes!.slice(0, 2)
  const first = citation.page_text.trim().split(/(?<=[。！？.!?])|\n/u)[0]
  const terms = [...first.matchAll(/[a-zA-Z0-9]+|[\p{Script=Han}]{1,3}/gu)]
  const answer = terms.at(-1)?.[0] ?? ''
  const anchor = { page_text: citation.page_text, figure_hashes: hashes, answer }
  const images = await Promise.all(hashes.map(read))
  const text = images.length ? await recognize(images, AbortSignal.timeout(30000)) : null
  const words = terms.map(t => t[0])
  const other = words.find(word => word !== answer)
  const claim = other && hashes.length && parseInt(hashes[0][0], 16) % 2
    ? first.slice(0, terms.at(-1)!.index) + other + first.slice(terms.at(-1)!.index! + answer.length) : first
  const key = claim === first ? '√' : '×'
  const mode = text === null || !other || (response && (response.claim !== claim ||
    response.card.answer !== answer || !['√', '×'].includes(response.choice))) ? 'ungraded'
    : visualPractice(response ? response.card : anchor, anchor, [text, citation.document, citation.label].join('\n'))
  return { images, anchor, claim, key, mode, citation, revealed: false, correct: response?.choice === key,
    batch: response ? response.batch : crypto.randomUUID() }
}
