import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useContext, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { request, tutorStream, type TutorPreview, type Workbench } from './api'
import { Reading } from './Reading'
import { useDocuments } from './Materials'
import { Privacy } from './Privacy'

export function Consent({ space }: { space: Workbench }) {
  const client = useQueryClient()
  const revoke = useMutation({
    networkMode: 'always',
    mutationFn: () => request<void>('/' + space.id + '/tutor/consent', 'DELETE'),
    onSuccess: () => client.invalidateQueries({ queryKey: ['space', space.id] }),
  })
  return (
    <div className="om-panel-card">
      <div className="om-section-header">
        <span className="om-section-title">空间级外发授权</span>
        <span
          aria-live="polite"
          className={space.outbound_consent ? 'om-badge om-badge-ok' : 'om-badge om-badge-warn'}
        >
          {space.outbound_consent ? '本空间已授权外发' : '本空间尚未授权外发'}
        </span>
      </div>
      <p className="om-muted-note">
        外发授权仅对当前空间生效。未授权时，本地检索与已核验练习仍可离线使用。
      </p>
      {space.outbound_consent && (
        <button className="self-start" disabled={revoke.isPending} onClick={() => revoke.mutate()}>
          撤销外发授权
        </button>
      )}
      {revoke.error && <span role="alert">未能撤销授权，请检查连接后重试。</span>}
    </div>
  )
}

type TutorProps = { space: Workbench; doubt?: string; topic?: string }

export function Tutor(props: TutorProps) {
  const { space } = props
  const draft = useRef('')
  const documents = useDocuments(space.id, false)
  if (useContext(Privacy)?.staleSources || !documents.isSuccess) return null
  const version = JSON.stringify([space.coverage, space.position, space.conflict?.active, documents.data])
  return <TutorSession key={version} {...props} draft={draft} />
}

function TutorSession({ space, doubt, topic, draft }: TutorProps & { draft: React.RefObject<string> }) {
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
      setProgress('正在连接模型…')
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
      return request<TutorPreview>('/' + space.id + '/tutor/preview', 'POST', topic ? { topic } : { query: subject })
    },
    onSuccess: ({ token }) => privacy?.setPreviewToken(token),
  })
  const data = preview.data?.token === privacy?.previewToken || generate.isSuccess || generate.isPending
    ? preview.data
    : undefined
  const pending = preview.isPending || generate.isPending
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
      <p>服务提供方 · {data.provider}</p>
      <p>模型 · {data.model}</p>
      <p className="whitespace-pre-wrap">{topic ? '生成变式' : '问题'} · {preview.variables}</p>
      {data.passages.map((source, index) => (
        <div key={index}>
          <h3>{source.document} · 第 {source.page} 页</h3>
          <blockquote className="whitespace-pre-wrap">{source.passage}</blockquote>
        </div>
      ))}
    </>
  )
  return (
    <section className="tutor" aria-label={topic ? 'AI 出题' : 'AI 辅导'}>
      <form
        className={!doubt && !topic ? 'follow-up' : undefined}
        onSubmit={(event) => {
          event.preventDefault()
          preview.mutate(topic ?? doubt ?? input.current!.value.trim())
        }}
      >
        {!doubt && !topic && (
          <label>
            向 AI 追问
            <input
              ref={input}
              required
              maxLength={500}
              pattern=".*\S.*"
              placeholder="输入问题"
              readOnly={pending}
              defaultValue={draft.current}
              onChange={(event) => {
                draft.current = event.target.value
                preview.reset()
              }}
            />
          </label>
        )}
        <button disabled={pending} ref={trigger}>
          {topic
            ? space.material_space && space.cards.length ? '生成本页变式' : '生成新变式 · ' + topic
            : doubt ? '预览这条追问' : '预览外发'}
        </button>
      </form>
      {preview.error && (
        <p role="alert">{preview.error instanceof TypeError ? '连接失败，请重新预览。' : preview.error.message}</p>
      )}
      {passages && previewHost && createPortal(
        <section className="om-panel-card" aria-label="待外发片段">
          <h2>待外发片段</h2>
          {passages}
          <p className="om-muted-note">请回到学习主区确认或取消外发。</p>
        </section>,
        previewHost,
      )}
      {data && passages && (
        <section className="detail" aria-label="外发预览" ref={review} tabIndex={-1}>
          <h2>外发预览</h2>
          {passages}
          <p>确认后将发送以上{topic ? '出题要求' : '问题'}和原文片段。撤销授权可阻止后续外发，已发送的内容无法收回。</p>
          <div className="flex flex-wrap gap-x-2">
            <button
              onClick={() => {
                privacy?.setPreviewToken()
                preview.reset()
                refocus()
              }}
            >
              取消外发
            </button>
            <button className="primary" onClick={() => generate.mutate(data.token)}>
              {data.granted ? '确认发送' : '授权并发送'}
            </button>
          </div>
        </section>
      )}
      {data && generate.isError && controller.current?.signal.aborted ? (
        <p role="status">已取消生成。{!topic && '问题已保留。'}</p>
      ) : data && !generate.isIdle && (
        <section className="detail" aria-label={topic ? '变式生成' : 'AI 回答'} ref={reply} tabIndex={-1}>
          {!generate.error && (
            <p role="status">{generate.isPending ? progress : topic ? '生成完成，正在打开练习…' : '回答完成'}</p>
          )}
          {generate.isPending && (
            <button
              autoFocus
              onClick={() => {
                controller.current?.abort()
                refocus()
              }}
            >
              取消生成
            </button>
          )}
          {generate.error ? (
            <>
              <p role="alert">
                {generate.error instanceof TypeError || generate.error instanceof SyntaxError
                  ? '连接中断，请重试。'
                  : generate.error.message}
              </p>
              <button onClick={() => generate.mutate(data.token)}>重试生成</button>
            </>
          ) : !topic && (
            <>
              <p className="whitespace-pre-wrap">{answer}</p>
              {generate.data?.citations.map((source, index) => (
                <div key={index}>
                  <h3>{source.document} · 第 {source.page} 页</h3>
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
