import { InkLayer } from './Ink'
import { useLanguage, type Translate } from './language'
import { useQuery, type UseQueryResult } from '@tanstack/react-query'
import { BookMarked, Lightbulb } from 'lucide-react'
import { useContext, useEffect, useRef, useState } from 'react'
import { readStep, request, type Citation } from './api'
import { Privacy } from './Privacy'
import { Selectable } from './Selection'

export function locator(t: Translate, { page, label }: Pick<Citation, 'page' | 'label'>) {
  return label && label !== 'Page ' + page ? label : t(`第 ${page} 页`, `Page ${page}`)
}

export function Figures({ citation }: { citation: Pick<Citation, 'document_id' | 'document' | 'page' | 'label' | 'figure_hashes'> }) {
  const { t } = useLanguage()
  const { space, staleSources } = useContext(Privacy)!
  if (staleSources) return null
  return citation.figure_hashes?.map((hash, i) => <Figure key={hash + i}
    path={`/${space}/documents/${citation.document_id}/pages/${citation.page}/figures/${hash}`}
    alt={citation.document + ' · ' + locator(t, citation) + ' · ' + t('插图 ', 'Figure ') + (i + 1)} />)
}

function Figure({ path, alt }: { path: string; alt: string }) {
  const { t } = useLanguage()
  const image = useQuery({ queryKey: ['figure', path], queryFn: () => request<string>(path), gcTime: 0 })
  if (image.error) return <span role="alert">{t('无法读取插图，请刷新。', 'Refresh to reload this figure.')}</span>
  return image.data && <img className="max-w-full h-auto my-2" src={image.data} alt={alt} />
}

export function SourceReview({ source, quiz, close }: { source: UseQueryResult<Citation>; quiz: boolean; close: () => void }) {
  const { t } = useLanguage()
  const [answer, setAnswer] = useState<string>()
  const unit = source.data
  if (source.isPending) return <p role="status">{t('正在读取原文…', 'Loading source…')}</p>
  if (!unit || source.error) return <button onClick={close}>{t('无法读取原文，返回本章', 'Source unavailable. Return to chapter')}</button>
  const text = unit.page_text.trim()
  const chars = Array.from(text)
  const split = Math.floor(chars.length / 2)
  return <article className="om-card" aria-label={t('学习区', 'Study area')}>
    <h1>{unit.document} · {locator(t, unit)}</h1>
    {quiz && <p>{t('原文回忆 · 仅供练习，不计入掌握记录。', 'Recall practice only. This does not affect mastery.')}</p>}
    {quiz && !answer ? <form className="materials" onSubmit={event => {
      event.preventDefault()
      setAnswer(String(new FormData(event.currentTarget).get('answer')).trim())
    }}>
      <p className="whitespace-pre-wrap">{chars.slice(0, split).join('')}…</p>
      <label>{t('补全原文', 'Complete the passage')}<textarea required name="answer" /></label>
      <button className="primary">{t('核对答案', 'Check answer')}</button>
    </form> : <>
      {answer && <p role="status">{answer === chars.slice(split).join('').trim()
        ? t('与原文一致。', 'Exact match.') : t('请对照原文核对差异。', 'Compare your response with the passage.')}</p>}
      <InkLayer citation={unit}><Selectable citation={unit}><p className="whitespace-pre-wrap">{unit.page_text}</p></Selectable></InkLayer>
      <Figures citation={unit} />
      <Reading citation={unit} />
    </>}
    <button onClick={close}>{t('返回本章', 'Return to chapter')}</button>
  </article>
}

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

export function CitedPage({ citation: { page_text, passage }, offset }: { citation: Citation; offset?: number }) {
  const start = offset === undefined ? page_text.indexOf(passage) : Array.from(page_text).slice(0, offset).join('').length
  if (start < 0) return page_text
  return <>{page_text.slice(0, start)}<mark>{passage}</mark>{page_text.slice(start + passage.length)}</>
}

export function Reading({ url, citation, offset }: { url?: string; citation: Citation; offset?: number }) {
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
        <button className="om-view-source" aria-expanded={open === 'citation'} onClick={(e) => toggle(e.currentTarget, 'citation')}>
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
            {citation.document} · {locator(t, citation)}
          </h2>
          <InkLayer citation={citation}><Selectable citation={citation}>
            <p className="whitespace-pre-line mt-3">
              <CitedPage citation={citation} offset={offset} />
            </p>
          </Selectable></InkLayer>
          <Figures citation={citation} />
          <button onClick={close}>{t('收起原文', 'Hide source')}</button>
        </section>
      )}
    </section>
  )
}
