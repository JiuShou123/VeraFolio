import { BookMarked, Lightbulb } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { Citation } from './api'

function Step({ url }: { url: string }) {
  const [text, setText] = useState('')
  useEffect(() => {
    const stream = new EventSource(url)
    stream.addEventListener('step', (event) => {
      stream.close()
      setText(JSON.parse(event.data))
    })
    stream.onerror = () => {
      stream.close()
      setText('暂时无法读取讲解。请收起后重试。')
    }
    return () => stream.close()
  }, [url])
  return <p role="status">{text || '正在展开这一步…'}</p>
}

export function Reading({ url, citation }: { url?: string; citation: Citation }) {
  const [open, setOpen] = useState<'step' | 'citation' | null>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const scrollTop = useRef(0)
  function close() {
    const button = trigger.current!
    button.focus({ preventScroll: true })
    button.closest('main')!.scrollTop = scrollTop.current
    setOpen(null)
  }
  function toggle(button: HTMLButtonElement, kind: 'step' | 'citation') {
    if (open === kind) return close()
    trigger.current = button
    scrollTop.current = button.closest('main')!.scrollTop
    setOpen(kind)
  }
  const [before, after] = citation.page_text.split(citation.passage)
  return (
    <section className="reading">
      <div className="flex gap-2 flex-wrap">
        {url && (
          <button aria-expanded={open === 'step'} onClick={(e) => toggle(e.currentTarget, 'step')}>
            <Lightbulb aria-hidden />
            这一步怎么来的？
          </button>
        )}
        <button aria-expanded={open === 'citation'} onClick={(e) => toggle(e.currentTarget, 'citation')}>
          <BookMarked aria-hidden />
          回到原文
        </button>
      </div>
      {open === 'step' && url && (
        <div className="detail">
          <Step url={url} />
          <button onClick={close}>收起这一步</button>
        </div>
      )}
      {open === 'citation' && (
        <section className="detail" aria-label="原文证据">
          <h2>
            {citation.document} · 第 {citation.page} 页
          </h2>
          <p className="whitespace-pre-line mt-3">
            {before}
            <mark>{citation.passage}</mark>
            {after}
          </p>
          <button onClick={close}>收起原文</button>
        </section>
      )}
    </section>
  )
}
