import { useLanguage } from './language'
import { BookMarked, Lightbulb } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { readStep, type Citation } from './api'

function Step({ url }: { url: string }) {
  const { t } = useLanguage()
  const [text, setText] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    readStep(url, controller.signal).then(setText).catch(() => {
      if (!controller.signal.aborted) setText(t('推导加载失败，请收起后重试。', 'Unable to load the steps. Close and retry.'))
    })
    return () => controller.abort()
  }, [url])
  return <p role="status">{text || t('正在加载推导…', 'Loading steps…')}</p>
}

export function CitedPage({ citation: { page_text, passage } }: { citation: Citation }) {
  const start = page_text.indexOf(passage)
  if (start < 0) return page_text
  return <>{page_text.slice(0, start)}<mark>{passage}</mark>{page_text.slice(start + passage.length)}</>
}

export function Reading({ url, citation }: { url?: string; citation: Citation }) {
  const { t } = useLanguage()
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
            {t('查看推导', 'View steps')}
          </button>
        )}
        <button aria-expanded={open === 'citation'} onClick={(e) => toggle(e.currentTarget, 'citation')}>
          <BookMarked aria-hidden />
          {t('回到原文', 'View source')}
        </button>
      </div>
      {open === 'step' && url && (
        <div className="detail">
          <Step url={url} />
          <button onClick={close}>{t('收起推导', 'Hide steps')}</button>
        </div>
      )}
      {open === 'citation' && (
        <section className="detail" aria-label={t('原文证据', 'Citation')}>
          <h2>
            {citation.document} · {t(`第 ${citation.page} 页`, `Page ${citation.page}`)}
          </h2>
          <p className="whitespace-pre-line mt-3">
            <CitedPage citation={citation} />
          </p>
          <button onClick={close}>{t('收起原文', 'Hide source')}</button>
        </section>
      )}
    </section>
  )
}
