import { BookMarked, Lightbulb } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { readStep, type Citation } from './api'

function Step({ url }: { url: string }) {
  const [text, setText] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    readStep(url, controller.signal).then(setText).catch(() => {
      if (!controller.signal.aborted) setText('暂时无法读取讲解。请收起后重试。')
    })
    return () => controller.abort()
  }, [url])
  return <p role="status">{text || '正在展开这一步…'}</p>
}

export function CitedPage({ citation: { page_text, passage } }: { citation: Citation }) {
  const start = page_text.indexOf(passage)
  if (start < 0) return page_text
  return <>{page_text.slice(0, start)}<mark>{passage}</mark>{page_text.slice(start + passage.length)}</>
}

export function Reading({ url, citation }: { url?: string; citation: Citation }) {
  const [open, setOpen] = useState<'step' | 'citation' | null>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const scrollTop = useRef(0)
  function scroller(button: HTMLButtonElement) {
    const pane = button.closest<HTMLElement>('.om-scroll-pane')
    return pane && getComputedStyle(pane).overflowY === 'auto' ? pane : button.closest('main')!
  }
  function close() {
    const button = trigger.current!
    button.focus({ preventScroll: true })
    scroller(button).scrollTop = scrollTop.current
    setOpen(null)
  }
  function toggle(button: HTMLButtonElement, kind: 'step' | 'citation') {
    if (open === kind) return close()
    trigger.current = button
    scrollTop.current = scroller(button).scrollTop
    setOpen(kind)
  }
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
            <CitedPage citation={citation} />
          </p>
          <button onClick={close}>收起原文</button>
        </section>
      )}
    </section>
  )
}
