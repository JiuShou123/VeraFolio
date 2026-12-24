import { curriculum } from './curriculum.ts'
import { englishLesson, lessonText } from './lessonText'
import { ZoomView } from './ZoomView'
import { ReaderDisplayControls } from './ReaderDisplay'
import { InkLayer } from './Ink'
import { useLanguage, type Translate } from './language'
import { useQuery, type UseQueryResult } from '@tanstack/react-query'
import { BookMarked, Lightbulb } from 'lucide-react'
import { Fragment, useContext, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { codeFence, heading, markdown } from './markdown'
import { recallPassage } from './study'
import { readStep, request, type Citation } from './api'
import { Privacy } from './Privacy'
import { Selectable } from './Selection'

export function locator(t: Translate, { page, label }: Pick<Citation, 'page' | 'label'>) {
  return label && label !== 'Page ' + page ? label : t(`第 ${page} 页`, `Page ${page}`)
}

export function readingTitle(t: Translate, citation: Citation) {
  const title = markdown.test(citation.document) && heading.exec(citation.page_text)
  if (title) return inline(title[1], true)
  return <>{citation.document}<span className="reader-location"> · {locator(t, citation)}</span></>
}

function inline(line: string, title = false) {
  return line.split(/(`[^`]+`|\*\*[^*]+\*\*|!?\[[^\[\]]+\]\([^()\s]+\)|(?<![$\\])\$(?!\s)[^$]+(?<!\s)\$(?!\$)|\\\(.+?\\\))/).map((part, index) => {
    if (index % 2 === 0) return part
    const Tag = part.startsWith('`') ? 'code' : part.startsWith('**') ? 'strong' : 'span'
    const math = part.startsWith('$') || part.startsWith('\\(')
    const link = Tag === 'span' && !math
    const start = link ? part.indexOf('[') + 1 : Tag === 'code' || part.startsWith('$') ? 1 : 2
    const end = link ? part.indexOf(']') : part.length - start
    if (title) return part.slice(start, end)
    return <Fragment key={index}>
      <span hidden>{part.slice(0, start)}</span>
      <Tag role={math ? 'math' : undefined}>{part.slice(start, end)}</Tag>
      <span hidden>{part.slice(end)}</span>
    </Fragment>
  })
}

export function MarkdownText({ text, first }: { text: string; first: boolean }) {
  const blocks: ReactNode[] = []
  const lines = text.split(/(\r?\n)/)
  const list = /^ {0,3}(?:([0-9]{1,9})[.)]|[-*+])[ \t]+(?=\S)/
  // Hidden delimiters keep Range.toString() aligned with the exact source used by Selectable.
  let prefix = ''
  for (let i = 0; i < lines.length; i += 2) {
    const line = lines[i]
    if (i) prefix += lines[i - 1]
    const title = heading.exec(line)
    if (!line.trim() || (first && !i && title)) {
      prefix += line
      continue
    }
    const math = /^\s*(\$\$|\\\[)/.exec(line)
    if (math) {
      const close = math[1] === '$$' ? '$$' : '\\]'
      let end = i
      while (end < lines.length && !(end === i ? line.slice(math[0].length) : lines[end]).trimEnd().endsWith(close)) end += 2
      if (end < lines.length) {
        const raw = lines.slice(i, end + 1).join('')
        const body = raw.trim().slice(2, -2).trim()
        const start = raw.indexOf(body, math[0].length)
        blocks.push(<div key={i} className="reader-equation" tabIndex={0}>
          <span hidden>{prefix + raw.slice(0, start)}</span>
          <span role="math">{body}</span>
          <span hidden>{raw.slice(start + body.length)}</span>
        </div>)
        i = end
        prefix = ''
        continue
      }
    }
    const fence = codeFence(line, '')
    let marker = list.exec(line)
    if (fence) {
      const start = i
      i += 2
      while (i < lines.length && codeFence(lines[i], fence)) i += 2
      const body = lines.slice(start + 2, i - 1).join('')
      blocks.push(<pre key={start}><span hidden>{prefix + lines.slice(start, start + 2).join('')}</span>
        <code>{body}</code>{i < lines.length && <span hidden>{lines[i - 1] + lines[i]}</span>}</pre>)
    } else if (title) {
      const hashes = line.slice(0, -title[1].length)
      const Title = (['h2', 'h2', 'h3', 'h4', 'h5', 'h6'] as const)[hashes.trim().length - 1]
      blocks.push(<Title key={i}><span hidden>{prefix + hashes}</span>{inline(title[1])}</Title>)
    } else if (marker) {
      const start = marker[1]
      const items = []
      while (marker) {
        items.push(<li key={i}><span hidden>{prefix + marker[0]}</span>{inline(lines[i].slice(marker[0].length))}</li>)
        if (i + 2 >= lines.length) break
        marker = list.exec(lines[i + 2])
        if (!marker || !!marker[1] !== !!start) break
        prefix = lines[i + 1]
        i += 2
      }
      blocks.push(start ? <ol key={i} start={Number(start)}>{items}</ol> : <ul key={i}>{items}</ul>)
    } else if (line.startsWith('> ')) {
      blocks.push(<blockquote key={i}><span hidden>{prefix + '> '}</span>{inline(line.slice(2))}</blockquote>)
    } else {
      blocks.push(<p key={i}><span hidden>{prefix}</span>{inline(line)}</p>)
    }
    prefix = ''
  }
  return <div className="om-markdown reader-prose">{blocks}</div>
}

export function Figures({ citation }: { citation: Pick<Citation, 'document_id' | 'document' | 'page' | 'label' | 'figure_hashes'> }) {
  const { t } = useLanguage()
  const { space, staleSources } = useContext(Privacy)!
  if (staleSources) return null
  return citation.figure_hashes?.map((hash, i) => <Figure key={hash + i} pdf={/\.pdf$/i.test(citation.document)}
    path={`/${space}/documents/${citation.document_id}/pages/${citation.page}/figures/${hash}`}
    alt={citation.document + ' · ' + locator(t, citation) + ' · ' + t('插图 ', 'Figure ') + (i + 1)} />)
}

function Figure({ path, alt, pdf }: { path: string; alt: string; pdf: boolean }) {
  const [open, setOpen] = useState(false)
  const { t } = useLanguage()
  const image = useQuery({ queryKey: ['figure', path], queryFn: () => request<string>(path), gcTime: 0 })
  if (image.error) return <span role="alert">{t('无法读取插图，请刷新。', 'Refresh to reload this figure.')}</span>
  if (!image.data) return null
  const img = <img className="max-w-full h-auto my-2" src={image.data} alt={alt} />
  if (!pdf) return img
  return <>
    <button className="pdf-figure" type="button" aria-haspopup="dialog" onClick={() => setOpen(true)}>{img}</button>
    {open && <PdfImageZoomOverlay path={path.replace('/figures/', '/crop/')} alt={alt} close={() => setOpen(false)} />}
  </>
}

function PdfImageZoomOverlay({ path, alt, close }: { path: string; alt: string; close: () => void }) {
  const { t } = useLanguage()
  const dialog = useRef<HTMLDialogElement>(null)
  const crop = useQuery({ queryKey: ['crop', path], queryFn: () => request<{src: string}>(path), gcTime: 0 })
  useEffect(() => { dialog.current!.showModal() }, [])
  return <dialog className="pdf-zoom" aria-label={alt} ref={dialog} onClose={close}>
    <div className="flex items-center justify-between gap-2">
      <strong>{alt}</strong>
      <button type="button" onClick={() => dialog.current!.close()}>{t('关闭','Close')}</button>
    </div>
    {crop.error ? <p role="alert">{t('无法读取插图，请刷新。','Refresh to reload this figure.')}</p>
      : crop.data ? <ZoomView><img draggable={false} className="w-full" src={crop.data.src} alt={alt} /></ZoomView>
      : <p role="status">{t('正在读取插图…','Loading figure…')}</p>}
  </dialog>
}

type SourceNote = { sourceNote?: RefObject<HTMLDetailsElement | null> }

export function SourceReview({ source, quiz, close, sourceNote, renderMarkdown }: SourceNote & {
  source: UseQueryResult<Citation>; quiz: boolean; close: () => void
  renderMarkdown: (unit: Citation) => ReactNode
}) {
  const { t } = useLanguage()
  const [answer, setAnswer] = useState<string>()
  const unit = source.data
  if (source.isPending) return <p role="status">{t('正在读取原文…', 'Loading source…')}</p>
  if (!unit || source.error) return <button onClick={close}>{t('无法读取原文，返回本章', 'Source unavailable. Return to chapter')}</button>
  const excerpt = quiz ? recallPassage(unit.page_text) : undefined
  const asking = excerpt && !answer
  const heading = <h1>{asking ? unit.document + ' · ' + locator(t, unit) : readingTitle(t, unit)}</h1>
  return <article className="om-card" aria-label={t('学习区', 'Study area')}>
    {asking && heading}
    {quiz && <p>{excerpt ? t('原文回忆 · 仅供练习，不计入掌握记录。', 'Recall practice only. This does not affect mastery.')
      : t('本页没有可用于练习的正文。', 'This page has no passage to practice.')}</p>}
    {asking ? <form className="materials" onSubmit={event => {
      event.preventDefault()
      setAnswer(String(new FormData(event.currentTarget).get('answer')).trim())
    }}>
      <p className="whitespace-pre-wrap">{excerpt.text.slice(0, -excerpt.last.length)}____{excerpt.passage.slice(excerpt.text.length)}</p>
      <label>{t('补全原文', 'Complete the passage')}<textarea required name="answer" /></label>
      <button className="primary">{t('核对答案', 'Check answer')}</button>
    </form> : <>
      {answer && excerpt && <p role="status">{answer === excerpt.last
        ? t('与原文一致。', 'Exact match.') : t('请对照原文核对差异。', 'Compare your response with the passage.')}</p>}
      <InkLayer citation={unit} heading={<>{heading}<ReaderDisplayControls /></>}>
        {markdown.test(unit.document) ? renderMarkdown(unit) :
          <Selectable citation={unit}><p className="reader-prose whitespace-pre-wrap">{unit.page_text}</p></Selectable>}
      </InkLayer>
      <Figures citation={unit} />
      <Reading citation={unit} sourceNote={sourceNote} />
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
  return <p role="status">{(text && t(text, englishLesson(text))) || t('正在加载推导…', 'Loading steps…')}</p>
}

export function CitedPage({ citation: { page_text, passage, document_id }, offset }: { citation: Citation; offset?: number }) {
  const { ui } = useLanguage()
  const { space } = useContext(Privacy)!
  if (!document_id && space === curriculum?.id && ui === 'en-US') {
    page_text = englishLesson(page_text)
    passage = englishLesson(passage)
    offset = undefined
  }
  const start = offset === undefined ? page_text.indexOf(passage) : Array.from(page_text).slice(0, offset).join('').length
  if (start < 0) return page_text
  return <>{page_text.slice(0, start)}<mark>{passage}</mark>{page_text.slice(start + passage.length)}</>
}

export function Reading({ url, citation, offset, sourceNote }: SourceNote & { url?: string; citation: Citation; offset?: number }) {
  const { t, ui } = useLanguage()
  const { space } = useContext(Privacy)!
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
    if (kind === 'citation' && sourceNote?.current) sourceNote.current.open = true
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
        <section className="detail" aria-label={t('原文出处', 'Citation')}>
          <InkLayer citation={citation} heading={<><h2>{citation.document_id ? citation.document : lessonText(space, ui)(citation.document)}<span className="reader-location"> · {locator(t, citation)}</span></h2><ReaderDisplayControls /></>}>
            <Selectable citation={citation}>
              <p className="whitespace-pre-line mt-3">
                <CitedPage citation={citation} offset={offset} />
              </p>
            </Selectable>
          </InkLayer>
          <Figures citation={citation} />
          <button onClick={close}>{t('收起原文', 'Hide source')}</button>
        </section>
      )}
    </section>
  )
}
