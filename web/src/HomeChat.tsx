import { useEffect, useRef, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import {
  ArrowUp, ChevronDown, CircleDashed, ClipboardList, FileSearch, Lightbulb,
  Map, Plug, Plus, Radical, Shapes, UserRound, Users, WandSparkles, Zap,
} from 'lucide-react'
import { useLanguage } from './language'
import { Clarifications, ModelConsent, QueuedMessages, TurnNavigator, useFollowups, useReply, type ClarificationAnswers } from './Conversation'
import { previewChat, type ChatMessage } from './providers'
import { storageUnavailable, transaction } from './storage'
import './HomeChat.css'

type Session = { id: string; updated: number; title: string; messages: ChatMessage[] }
type Preview = NonNullable<ReturnType<typeof previewChat>>
const historyKey = 'home-conversation'

function Reply({ text }: { text: string }) {
  const inline = (line: string) => line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, i) =>
    i % 2 === 0 ? part : part.startsWith('`') ? <code key={i}>{part.slice(1,-1)}</code> :
      <strong key={i}>{part.slice(2,-2)}</strong>)
  return text.split(/\r?\n\s*\n/).map((block, i) => {
    const lines = block.split(/\r?\n/)
    if (lines.every(line => /^[-*] /.test(line)))
      return <ul key={i}>{lines.map((line, j) => <li key={j}>{inline(line.slice(2))}</li>)}</ul>
    if (/^#{1,3} /.test(block)) return <h2 key={i}>{inline(block.replace(/^#+ /, ''))}</h2>
    return <p key={i}>{inline(block)}</p>
  })
}

export function useHomeChat({ configure }: { configure: () => void }) {
  const { t, output } = useLanguage()
  const [draft, setDraft] = useState('')
  const live = useReply()
  const followups = useFollowups()
  const [backups,setBackups] = useState<number[]>([])
  const [active, setActive] = useState<string | null>(null)
  const [preview, setPreview] = useState<Preview | null>(null)
  const modes = [
    [Lightbulb, '解释', 'Explain'], [Radical, '解题', 'Solve'], [ClipboardList, '练习', 'Practice'],
    [Map, '规划', 'Plan'], [FileSearch, '研究', 'Research'],
  ] as const
  const [mode, setMode] = useState('')
  const [task, setTask] = useState(false)
  const [style, setStyle] = useState('')
  const [steps, setSteps] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const upload = useMutation({
    networkMode: 'always', gcTime: 0,
    mutationFn: async (source: File) => {
      if (!/\.(md|txt)$/i.test(source.name) || source.size > 65536) throw new Error('Invalid text file')
      return new TextDecoder('utf-8', { fatal: true }).decode(await source.arrayBuffer())
    },
  })
  const request = useRef<AbortController | null>(null)
  const latest = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const history = useQuery({
    queryKey: [historyKey], gcTime: 0, enabled: !storageUnavailable,
    queryFn: async () => (await transaction<Session[]>('settings', 'readonly', store =>
      store.getAll(IDBKeyRange.bound([historyKey], [historyKey, []]))))!.sort((a,b) => b.updated - a.updated),
  })
  const sessions = history.data === undefined ? [] : history.data
  const current = sessions.find(s => s.id === active)
  const send = useMutation({
    gcTime: 0, networkMode: 'always',
    mutationFn: async ({ review, signal }: { review: Preview; signal: AbortSignal }) => {
      const stream = live.start(signal)
      await review.confirm(signal, backups, stream)
      const {text,cards} = stream.result()
      const messages: ChatMessage[] = [...review.previous, {role:'user',content:review.messages.at(-1)!.content},
        { role: 'assistant', content:text, cards }]
      let id = current?.id ?? crypto.randomUUID()
      const updated = Date.now()
      let title = current?.title ?? Array.from(messages[0].content).slice(0, 45).join('')
      await transaction('settings', 'readwrite', store => {
        const previous = store.get([historyKey, id])
        previous.onsuccess = () => {
          // Keep both branches if another tab appended a turn after this preview.
          if (current && previous.result.messages.length !== messages.length - 2) {
            id = crypto.randomUUID()
            title += ' · ' + Array.from(messages.at(-2)!.content).slice(0, 20).join('')
          }
          store.put({ id, updated, title, messages }, [historyKey, id])
        }
      })
      await history.refetch()
      return id
    },
    onSuccess: (id, { signal }) => {
      if (signal.aborted) return
      setDraft('')
      setActive(id)
    },
    onSettled: (_, __, { signal }) => { if (!signal.aborted) setPreview(null) },
  })
  useEffect(() => () => request.current?.abort(), [])
  useEffect(() => {
    latest.current?.scrollIntoView({ block: 'end' })
  }, [active, preview, current?.updated, send.isPending])
  function select(id: string | null) {
    request.current?.abort()
    upload.reset()
    followups.clear()
    setPreview(null)
    setDraft('')
    setActive(id)
    setMode('')
    send.reset()
  }
  function review(value = draft, choice?: ClarificationAnswers) {
    const language = output === 'en-US' ? 'Respond in English.' : '请用中文回答。'
    const selected = modes.find(([, , name]) => name === mode)
    const instructions = [language]
    if (selected) instructions.push(output === 'en-US' ? selected[2] + '.' : '模式为' + selected[1] + '。')
    if (steps) instructions.push(output === 'en-US' ? 'Explain each step.' : '分步说明。')
    if (style === 'brief') instructions.push(output === 'en-US' ? 'Be concise.' : '请简洁回答。')
    if (style === 'detail') instructions.push(output === 'en-US' ? 'Give details.' : '请详细回答。')
    let previous = current ? current.messages : []
    if (choice) {
      const { turn, callId, values } = choice
      previous = previous.slice()
      const message = previous[turn]
      previous[turn] = { ...message, cards: message.cards!.map(card=>
        card.call_id === callId ? { ...card, answers:values } : card) }
    }
    const next = previewChat(task ? 'task' : 'main', instructions.join(' '), previous, value.trim())
    setDraft(value)
    setBackups([])
    if (!next) return configure()
    send.reset()
    setPreview(next)
  }
  const done = <div className="vf-complete"><CircleDashed aria-hidden/>{t('完成', 'Done')}</div>
  const conversation = current || preview || followups.queued.length || followups.draft ? <div className="vf-messages">
    {current && <TurnNavigator key={current.id} questions={current.messages.filter(m=>m.role==='user').map(m=>m.content)}>
      {current.messages.map(({role,content,cards},i) => role === 'user' ?
        <p data-question tabIndex={-1} className="vf-question" key={i}>{content}</p> :
        <article key={i}>{done}{content && <Reply text={content}/>}
          {cards && <Clarifications cards={cards} turn={i} draft={false} submit={followups.add}/>}
        </article>)}
    </TurnNavigator>}
    {preview && (send.isPending ? <>
      <p className="vf-question">{draft}</p>
      <p role="status">{live.progress}</p>
      {live.text && <article><Reply text={live.text}/></article>}
      <Clarifications cards={live.cards} draft submit={followups.add}/>
      <button onClick={() => { request.current!.abort(); send.reset(); setPreview(null) }}>{t('停止', 'Stop')}</button>
    </> : <section className="vf-review" aria-label={t('外发预览','Request preview')}>
      <h2>{t('外发预览','Request preview')}</h2>
      <p>{preview.endpoint} · {preview.model}</p>
      <ol>{preview.messages.map((message,i) =>
        <li key={i} aria-label={message.role === 'system' ? t('指令','Instructions') :
          message.role === 'user' ? t('提问','Question') : t('回答','Answer')}>{message.content}</li>)}</ol>
      <ModelConsent data={preview} selected={backups} change={setBackups}/>
      <p>{t('确认后将发送以上内容，可能产生费用。', 'Sending this content may incur charges.')}</p>
      <button onClick={() => setPreview(null)}>{t('取消', 'Cancel')}</button>
      <button className="primary" onClick={() => {
        request.current = new AbortController()
        send.mutate({ review: preview, signal: request.current.signal })
      }}>{t('仅发送这一次', 'Send once')}</button>
    </section>)}
    <QueuedMessages busy={send.isPending} followups={followups} reviewing={!!preview} review={(value,choice)=>{
      if (draft.trim() && draft !== value) followups.add(draft)
      review(value,choice)
    }}/>
    <div ref={latest}/>
  </div> : null
  const busy = send.isPending || upload.isPending
  const canReview = !busy && !preview && !!draft.trim() && history.isSuccess
  const attach = t('添加文本文件', 'Add a text file')
  const stepLabel = t('分步说明', 'Explain each step')
  const switchModel = t('切换主模型与任务模型', 'Switch main and task models')
  const composer = <div className="vf-compose" data-compact={!!conversation}>
    {(storageUnavailable || history.isError) && <p role="alert">{t('无法读取本机对话。', 'Cannot access local conversations.')}</p>}
    {upload.isError && <p role="alert">{t('请选择不超过 64 KB 的 UTF-8 文本或 Markdown 文件。', 'Choose a UTF-8 .txt or .md file up to 64 KB.')}</p>}
    {send.isError && <p role="alert">{t('无法完成对话，请检查模型设置和本机存储后重新预览。', 'Check model settings and device storage, then preview again.')}</p>}
    <fieldset disabled={busy}>
    <div className="vf-compose-box">
      <textarea ref={input} rows={1} aria-label={t('输入问题', 'Message')} value={draft} readOnly={send.isPending}
        onChange={e => { setPreview(null); setDraft(e.target.value) }}
        placeholder={t('今天想了解什么？', 'How can I help you today?')}
        onKeyDown={event => {
          if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault()
            if (canReview) review()
          }
        }} />
      <div className="vf-compose-actions">
        <input type="file" hidden ref={file} aria-label={attach} accept=".md,.txt" onChange={event => {
          const source = event.target.files![0]
          if (source) {
            setPreview(null)
            upload.mutate(source, { onSuccess: text => {
              setDraft(previous => previous ? previous + '\n' + text : text)
              input.current?.focus()
            } })
            event.target.value = ''
          }
        }}/>
        <button title={attach} aria-label={attach} onClick={() => file.current!.click()}><Plus aria-hidden/></button>
        <button title={switchModel} aria-label={switchModel} aria-pressed={task}
          onClick={() => { setPreview(null); setTask(!task) }}><Zap aria-hidden fill="currentColor"/></button>
        <button aria-label={t('预览外发','Preview request')} onClick={()=>review()} disabled={!canReview} className="vf-submit"><ArrowUp aria-hidden/></button>
      </div>
    </div>
    <div className="vf-tray" onChange={() => setPreview(null)}>
      <label><Shapes aria-hidden/>
        <select aria-label={t('回答模式','Answer mode')} value={mode} onChange={e => setMode(e.target.value)}>
          <option value="">{t('模式','Mode')}</option>
          {modes.map(([, zh, en]) => <option key={en} value={en}>{t(zh, en)}</option>)}
        </select><ChevronDown aria-hidden/></label>
      <button aria-label={stepLabel} title={stepLabel} aria-pressed={steps}
        onClick={() => { setPreview(null); setSteps(!steps) }}><WandSparkles aria-hidden/></button>
      <button aria-label={t('配置服务','Configure provider')} title={t('配置服务','Configure provider')} onClick={configure}><Plug aria-hidden/></button>
      <label><Users aria-hidden/>
        <select aria-label={t('对话模型','Chat model')} value={task ? 'task' : 'main'} onChange={e => setTask(e.target.value === 'task')}>
          <option value="main">{t('主模型','Main model')}</option>
          <option value="task">{t('任务模型','Task model')}</option>
        </select><ChevronDown aria-hidden/></label>
      <label><UserRound aria-hidden/><span>{t('偏好','Preferences')}</span>
        <select aria-label={t('回答偏好','Response preference')} value={style} onChange={e => setStyle(e.target.value)}>
          <option value="">{t('默认','Default')}</option>
          <option value="brief">{t('简洁','Concise')}</option>
          <option value="detail">{t('详细','Detailed')}</option>
        </select><ChevronDown aria-hidden/></label>
    </div>
    {!conversation && <div className="vf-modes">
      {modes.map(([Icon, zh, en]) => <button key={en} aria-pressed={mode === en}
        onClick={() => { setMode(mode === en ? '' : en); input.current!.focus() }}>
        <Icon aria-hidden/>{t(zh, en)}
      </button>)}
    </div>}
    </fieldset>
  </div>
  return { active, sessions, select, conversation, composer }
}
