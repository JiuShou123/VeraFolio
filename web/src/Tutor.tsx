import { useLanguage } from './language'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useContext, useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react'
import { createPortal } from 'react-dom'
import { request, tutorStream, type Citation, type TutorPreview, type Workbench } from './api'
import { Selectable } from './Selection'
import { Widget } from './Widget'
import { Figures, locator, Reading } from './Reading'
import { useDocuments } from './Materials'
import { Privacy } from './Privacy'

export function Consent({ space }: { space: Workbench }) {
  const { t } = useLanguage()
  const client = useQueryClient()
  const revoke = useMutation({
    networkMode: 'always',
    mutationFn: () => request<void>('/' + space.id + '/tutor/consent', 'DELETE'),
    onSuccess: () => client.invalidateQueries({ queryKey: ['space', space.id] }),
  })
  return (
    <div className="om-panel-card">
      <div className="om-section-header">
        <span className="om-section-title">{t('空间级外发授权', 'Sharing consent for this space')}</span>
        <span
          aria-live="polite"
          className={space.outbound_consent ? 'om-badge om-badge-ok' : 'om-badge om-badge-warn'}
        >
          {space.outbound_consent ? t('本空间已授权外发', 'Sharing authorized') : t('本空间尚未授权外发', 'Sharing not authorized')}
        </span>
      </div>
      <p className="om-muted-note">
        {t('外发授权仅对当前空间生效。未授权时，本地检索与已核验练习仍可离线使用。', 'Consent applies only to this space. Local search and verified practice work offline without consent.')}
      </p>
      {space.outbound_consent && (
        <button className="self-start" disabled={revoke.isPending} onClick={() => revoke.mutate()}>
          {t('撤销外发授权', 'Revoke consent')}
        </button>
      )}
      {revoke.error && <span role="alert">{t('未能撤销授权，请检查连接后重试。', 'Unable to revoke consent. Check your connection and retry.')}</span>}
    </div>
  )
}

type TutorProps = { space: Workbench; task?: 'summary' | 'rubric'; prefill?: Ref<(text: string) => void>; initial?: string; doubt?: string; topic?: string }

export function Tutor(props: TutorProps) {
  const { space } = props
  const [draft, setDraft] = useState(props.initial ?? '')
  const session = useRef<(text: string) => void>(null)
  const { t } = useLanguage()
  useImperativeHandle(props.prefill, () => text => (session.current ?? setDraft)(text))
  const documents = useDocuments(space.id, false)
  if (useContext(Privacy)?.staleSources) return null
  if (!documents.isSuccess) return draft ? (
    <label>{t('资料暂不可用，追问已保留', 'Sources unavailable. Question retained')}
      <input className="max-w-full" readOnly value={draft} />
    </label>
  ) : null
  const version = JSON.stringify([space.domain, space.coverage, space.position, space.conflict?.active, documents.data])
  return <TutorSession key={version} {...props} prefill={session} draft={draft} setDraft={setDraft} />
}

function TutorSession({ space, task, prefill, doubt, topic, draft, setDraft }: TutorProps & {
  draft: string
  setDraft: (text: string) => void
}) {
  const { t, output } = useLanguage()
  const [role, setRole] = useState('main')
  const privacy = useContext(Privacy)
  const previewHost = privacy?.preview
  const input = useRef<HTMLInputElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const refocus = () => (input.current ?? trigger.current)?.focus()
  const review = useRef<HTMLElement>(null)
  const reply = useRef<HTMLElement>(null)
  const client = useQueryClient()
  const [progress, setProgress] = useState('')
  const [answer, setAnswer] = useState('')
  const controller = useRef<AbortController | null>(null)
  useEffect(() => () => controller.current?.abort(), [])
  const generate = useMutation({
    networkMode: 'always',
    gcTime: 0,
    mutationFn: (token: string) => {
      setProgress(t('正在连接模型…', 'Connecting to model…'))
      setAnswer('')
      controller.current = new AbortController()
      return tutorStream(space.id, token, controller.current.signal, setProgress, (text) =>
        setAnswer((value) => value + text),
      )
    },
    onSettled: () => {
      if (reply.current?.contains(document.activeElement)) reply.current.focus()
      void client.invalidateQueries({ queryKey: ['space', space.id] })
    },
  })
  const preview = useMutation({
    networkMode: 'always',
    gcTime: 0,
    // The server replaces the one token shared by all tutors in a space.
    scope: { id: 'preview/' + space.id },
    onMutate: () => generate.reset(),
    mutationFn: (subject: string) => {
      privacy?.setPreviewToken()
      return request<TutorPreview>('/' + space.id + '/tutor/preview', 'POST', {
        ...(topic ? { topic } : { query: subject, task }),
        model_role: role,
        output_language: output,
      })
    },
    onSuccess: ({ token }) => privacy?.setPreviewToken(token),
  })
  useEffect(() => {
    if (generate.isIdle && !preview.isIdle) preview.reset()
  }, [output])
  const data = preview.data?.token === privacy?.previewToken || generate.isSuccess || generate.isPending
    ? preview.data
    : undefined
  const pending = preview.isPending || generate.isPending
  function ask(text: string) {
    setDraft(text)
    if (generate.isIdle) preview.reset()
    input.current!.focus()
  }
  useImperativeHandle(prefill, () => ask)
  useEffect(() => {
    if (!space.outbound_consent) {
      controller.current?.abort()
      preview.reset()
    }
  }, [space.outbound_consent])
  useEffect(() => {
    if (data) review.current?.focus()
  }, [data])
  const passages = data && generate.isIdle && (
    <>
      <p>{t('服务提供方 ·', 'Provider ·')} {data.provider}</p>
      <p>{t('模型 ·', 'Model ·')} {data.model}</p>
      <p className="whitespace-pre-wrap">{topic ? t('生成变式', 'Generate variant') : t('问题', 'Question')} · {preview.variables}</p>
      {data.playbook && <pre className="whitespace-pre-wrap wrap-anywhere">{data.playbook}</pre>}
      <details>
        <summary>{t('资料清单', 'Source inventory')} · {data.manifest.count} · {data.manifest.index_health === 'ready'
          ? t('索引就绪', 'Index ready') : t('需要重建索引', 'Rebuild needed')}</summary>
        {data.manifest.documents.map(({ name, units, scan_pages }, i) =>
          <p key={i}>{name} · {units} {t('个单元', 'units')} · {scan_pages.length
            ? t('未解析页 ', 'Unparsed pages ') + scan_pages.join(', ') : t('已解析', 'Parsed')}</p>)}
      </details>
      {data.passages.map((source, index) => (
        <div key={index}>
          <h3>{source.document} · {locator(t, source)}</h3>
          <blockquote className="whitespace-pre-wrap">{source.passage}</blockquote>
        </div>
      ))}
    </>
  )
  return (
    <section className="tutor" aria-label={topic ? t('AI 出题', 'AI questions') : t('AI 辅导', 'AI tutor')}>
      {!topic && (
        <div className="flex flex-wrap items-end gap-2">
          <label>
            {t('使用模型', 'Use model')}
            <select className="min-h-11 rounded-lg border px-2" disabled={pending} value={role}
              onChange={event => {
                setRole(event.target.value)
                preview.reset()
              }}>
              <option value="main">{t('主模型', 'Main model')}</option>
              <option value="task">{t('任务模型', 'Task model')}</option>
            </select>
          </label>
          {!doubt && role === 'task' && [
            t('为本页拟标题', 'Name this page'),
            t('整理成闪卡', 'Format a flashcard'),
            t('修正排版', 'Fix formatting'),
          ].map(task => (
            <button type="button" key={task} disabled={pending} onClick={() => {
              setDraft(task)
              input.current!.focus()
              preview.reset()
            }}>{task}</button>
          ))}
        </div>
      )}
      <form
        className={!doubt && !topic ? 'follow-up' : undefined}
        onSubmit={(event) => {
          event.preventDefault()
          preview.mutate(topic ?? doubt ?? draft.trim())
        }}
      >
        {!doubt && !topic && (
          <label>
            {t('向 AI 追问', 'Ask the tutor')}
            <input
              ref={input}
              required
              maxLength={500}
              pattern=".*\S.*"
              placeholder={t('输入问题', 'Enter a question')}
              readOnly={pending}
              value={draft}
              onChange={(event) => {
                setDraft(event.target.value)
                preview.reset()
              }}
            />
          </label>
        )}
        <button disabled={pending} ref={trigger}>
          {topic
            ? space.material_space && space.cards.length ? t('生成本页变式', 'Generate a variant for this page') : t('生成新变式 · ', 'Generate a new variant · ') + topic
            : doubt ? t('预览追问', 'Preview follow-up') : t('预览外发', 'Preview request')}
        </button>
      </form>
      {preview.error && (
        <p role="alert">{preview.error instanceof TypeError ? t('连接失败，请重新预览。', 'Connection failed. Preview again.') : preview.error.message}</p>
      )}
      {passages && previewHost && createPortal(
        <section className="om-panel-card" aria-label={t('待外发片段', 'Passages to share')}>
          <h2>{t('待外发片段', 'Passages to share')}</h2>
          {passages}
          <p className="om-muted-note">{t('请回到学习主区确认或取消外发。', 'Return to Study to confirm or cancel.')}</p>
        </section>,
        previewHost,
      )}
      {data && passages && (
        <section className="detail" aria-label={t('外发预览', 'Request preview')} ref={review} tabIndex={-1}>
          <h2>{t('外发预览', 'Request preview')}</h2>
          {passages}
          <p>{t('确认后将发送以上', 'Confirm to send this ')}{topic ? t('出题要求', 'question request') : t('问题', 'Question')}{t('和原文片段。撤销授权可阻止后续外发，已发送的内容无法收回。', ' and the passages above. Revoking consent blocks future requests. Sent content cannot be recalled.')}</p>
          <div className="flex flex-wrap gap-x-2">
            <button
              onClick={() => {
                privacy?.setPreviewToken()
                preview.reset()
                refocus()
              }}
            >
              {t('取消外发', 'Cancel request')}
            </button>
            <button className="primary" onClick={() => generate.mutate(data.token)}>
              {data.granted ? t('确认发送', 'Send') : t('授权并发送', 'Allow and send')}
            </button>
          </div>
        </section>
      )}
      {data && generate.isError && controller.current?.signal.aborted ? (
        <p role="status">{t('已取消生成。', 'Generation cancelled. ')}{!topic && t('问题已保留。', 'Your question is saved.')}</p>
      ) : data && !generate.isIdle && (
        <section className="detail" aria-label={topic ? t('变式生成', 'Variant generation') : t('AI 回答', 'AI answer')} ref={reply} tabIndex={-1}>
          {!generate.error && (
            <p role="status">{generate.isPending ? progress : topic ? t('生成完成，正在打开练习…', 'Ready. Opening practice…') : t('回答完成', 'Answer complete')}</p>
          )}
          {generate.isPending && (
            <button
              autoFocus
              onClick={() => {
                controller.current?.abort()
                refocus()
              }}
            >
              {t('取消生成', 'Cancel generation')}
            </button>
          )}
          {generate.error ? (
            <>
              <p role="alert">
                {generate.error instanceof TypeError || generate.error instanceof SyntaxError
                  ? t('连接中断，请重试。', 'Connection interrupted. Retry.')
                  : generate.error.message}
              </p>
              <button onClick={() => generate.mutate(data.token)}>{t('重试生成', 'Retry generation')}</button>
            </>
          ) : !topic && (
            <>
              <WidgetText text={answer} space={space} onPrompt={doubt ? undefined : ask} />
              {generate.data?.citations.map((source, index) => (
                <div key={index}>
                  <h3>{source.document} · {locator(t, source)}</h3>
                  <Figures citation={source} />
                  <Reading citation={source} />
                </div>
              ))}
            </>
          )}
        </section>
      )}
    </section>
  )
}

export function WidgetText({ text, space, onPrompt, citation, offset, field }: {
  text: string; space: Workbench; onPrompt?: (text: string) => void
  citation?: Citation; offset?: number; field?: 'source' | 'body'
}) {
  const { t } = useLanguage()
  const [question, setQuestion] = useState<{ context: string; draft: string }>()
  const draft = question?.context === text ? question.draft : undefined
  const maxWidgets = 8
  const fence = /^```(?:verafolio|openmind)-(\w+)[ \t]*\r?\n([\s\S]*?)^```[ \t]*\r?$/gm
  const blocks = text.split(fence)
  const starts = [0, ...Array.from(text.matchAll(fence), match => match.index + match[0].length)]
  return <>
    {blocks.map((part, index) => {
      if (index % 3 === 0 && part.trim()) {
        const prose = <p key={index} className="whitespace-pre-wrap">{part}</p>
        if (!citation) return prose
        const start = (offset ?? 0) + Array.from(text.slice(0, starts[index / 3])).length
        return <Selectable key={index} citation={citation} field={field} offset={start}>{prose}</Selectable>
      }
      if (index % 3 !== 1) return null
      const ordinal = (index - 1) / 3
      if (ordinal > maxWidgets) return null
      if (ordinal === maxWidgets) return <p key={index} role="alert">
        {t('每段最多显示 8 个图示，请拆分资料。', 'Split this passage to display more than 8 diagrams.')}
      </p>
      return <Widget key={index} kind={part} source={blocks[index + 1]}
        onPrompt={onPrompt ?? (draft => setQuestion({ context: text, draft }))} />
    })}
    {draft && (space.tutor_available && !space.quiz_pending
      ? <Tutor key={draft} initial={draft} space={space} />
      : <label>{t('向 AI 追问', 'Ask the tutor')}<input readOnly value={draft} className="max-w-full" />
        {t('请在设置中配置模型，回到精读页后追问。', 'Configure a model in Settings and return to reading to ask this question.')}</label>)}
  </>
}
