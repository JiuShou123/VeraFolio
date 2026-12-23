import { useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { useMutation } from '@tanstack/react-query'
import { request, type Citation } from './api'
import { fingerprint, type Anchor, type SelectionPreview, type SelectionRequest, type Thread } from './study'
import { Privacy } from './Privacy'
import { useLanguage } from './language'

export function Selectable({ children, citation, offset = 0, field = 'source' }: {
  children: ReactNode; citation?: Citation; offset?: number; field?: 'source' | 'body' | 'formula'
}) {
  const ref = useRef<HTMLDivElement>(null)
  const { space, staleSources } = useContext(Privacy)!
  const [span, setSpan] = useState<{ quote: string; start: number }>()
  useEffect(() => {
    setSpan(undefined)
    if (!citation || staleSources) return
    function select() {
      const selection = document.getSelection()
      if (!selection?.rangeCount || selection.isCollapsed) return
      const range = selection.getRangeAt(0)
      if (!ref.current!.contains(range.commonAncestorContainer)) {
        setSpan(undefined)
        return
      }
      const quote = range.toString()
      if (!quote.trim()) return
      const prefix = document.createRange()
      prefix.selectNodeContents(ref.current!)
      prefix.setEnd(range.startContainer, range.startOffset)
      setSpan({ quote, start: offset + Array.from(prefix.toString()).length })
    }
    document.addEventListener('selectionchange', select)
    return () => document.removeEventListener('selectionchange', select)
  }, [space, citation?.document_id, citation?.page, citation?.page_text, staleSources, offset])
  return <>
    <div className="contents" ref={ref}>{children}</div>
    {citation && span && !staleSources && <Actions key={JSON.stringify([field, span])}
      citation={citation} anchor={{ ...span, field, document_id: citation.document_id ?? space, unit_index: citation.page }} />}
  </>
}

function Actions({ anchor, citation }: { anchor: Omit<Anchor, 'fingerprint'>; citation: Citation }) {
  const { quote } = anchor
  const { space, tutorAvailable } = useContext(Privacy)!
  const { t, output } = useLanguage()
  const [query, setQuery] = useState('')
  const [history, setHistory] = useState<Thread>()
  const [preview, setPreview] = useState<SelectionPreview>()
  useEffect(() => setPreview(undefined), [output, tutorAvailable])
  const thread = useMutation({
    networkMode: 'always', gcTime: 0,
    mutationFn: async (action: Omit<SelectionRequest, 'anchor' | 'output_language'>) =>
      request<Thread | { preview: SelectionPreview }>('/' + space + '/study/selection', 'POST', {
        ...action, output_language: output, anchor: { ...anchor, fingerprint: await fingerprint(citation) },
      }),
    onMutate: () => setPreview(undefined),
    onSuccess: (result, action) => {
      if ('preview' in result) return setPreview(result.preview)
      setHistory(result)
      if (action.query) setQuery('')
    },
  })
  const [playing, setPlaying] = useState(false)
  const [error, setError] = useState(false)
  const [open, setOpen] = useState(false)
  useEffect(() => () => { if (playing) speechSynthesis.cancel() }, [playing])
  function read() {
    if (playing) return setPlaying(false)
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) return setError(true)
    const speech = new SpeechSynthesisUtterance(quote)
    speech.lang = /\p{Script=Han}/u.test(quote) ? 'zh-CN' : /[a-z]{3,}/i.test(quote) ? 'en-US' : output
    speech.voice = speechSynthesis.getVoices().find(v => v.localService && v.lang === speech.lang) ?? null
    speech.onend = () => setPlaying(false)
    speech.onerror = event => {
      setPlaying(false)
      if (!['canceled', 'interrupted'].includes(event.error)) setError(true)
    }
    setError(false)
    setPlaying(true)
    speechSynthesis.speak(speech)
  }
  return <>
    <div className="flex flex-wrap gap-1" role="group" aria-label={t('选区操作', 'Selection actions')}>
      <button aria-expanded={open} onClick={() => {
        if (!open && !thread.isPending) thread.mutate({})
        setOpen(!open)
      }}>{t('微追问', 'Little Tutor')}</button>
      <button onClick={read}>{playing ? t('停止', 'Stop') : t('朗读', 'Read aloud')}</button>
      <button disabled={thread.isPending || history?.saved} onClick={() => thread.mutate({ flashcard: true })}>
        {history?.saved ? t('已转闪卡', 'Saved to cards') : t('转闪卡', 'Make flashcard')}
      </button>
    </div>
    {error && <p role="alert">{t('朗读不可用，请检查系统语音。', 'Cannot read aloud. Check system voices.')}</p>}
    {thread.error && <p role="alert">{thread.error.message}</p>}
    {open && <section className="detail tutor" aria-label={t('划词微追问', 'Selection thread')}>
      <blockquote className="om-cite-quote">{quote}</blockquote>
      {history?.turns.map(turn => <div key={turn.id}>
        <strong>{turn.query}</strong>
        <p>{turn.model ? t('模型回答', 'Model response') : t('本页摘录', 'Page excerpt')} · {turn.answer}</p>
      </div>)}
      <form className="follow-up" onSubmit={event => {
        event.preventDefault()
        thread.mutate({ query: query.trim() })
      }}>
        <label>{t('选段疑问', 'Question about the selection')}
          <input value={query} onChange={e => {
            setQuery(e.target.value)
            setPreview(undefined)
          }} required maxLength={500} readOnly={thread.isPending} />
        </label>
        <button disabled={!query.trim() || thread.isPending}>{t('查本页', 'Search this page')}</button>
      </form>
      {tutorAvailable && (preview && preview.output_language === output ? <div className="grid gap-2">
        <p>{preview.provider} · {preview.model} · {preview.output_language}</p>
        <p>{preview.playbook ? t('发送以下技能、选段和问题', 'Send these instructions, quote and question')
          : t('仅发送以下选段和问题', 'Send only this quote and question')}</p>
        {preview.playbook && <pre className="whitespace-pre-wrap wrap-anywhere">{preview.playbook}</pre>}
        <blockquote>{preview.quote}</blockquote>
        <p>{preview.query}</p>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => setPreview(undefined)}>{t('取消外发', 'Cancel request')}</button>
          <button className="primary" onClick={() => thread.mutate({ query: query.trim(), consent: preview })}>
            {t('仅发送本次', 'Allow once')}
          </button>
        </div>
      </div> : <button disabled={!query.trim() || thread.isPending}
        onClick={() => thread.mutate({ query: query.trim(), preview: true })}>
        {t('预览选段外发', 'Preview sharing')}
      </button>)}
    </section>}
  </>
}
