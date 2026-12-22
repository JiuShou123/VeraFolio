import { useMutation, useQueryClient, type UseMutateFunction } from '@tanstack/react-query'
import { List } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  request,
  type Action,
  type BatchResult,
  type DraftSubmission,
  type Question,
  type Workbench,
} from './api'
import { localDraft, unsavedSheet } from './storage'
import { SyncStatus } from './Privacy'

const pendingSync = '尚未保存到服务器，本机已保留草稿。'
const storageError = '尚未保存，本机存储不可用。请保留页面并重试。'

function choices(question: Question) {
  return question.options.join('') === '√×' ? '√×' : 'ABCD'
}

function preview(question: Question, raw = '') {
  const value = raw
    .trim()
    .toUpperCase()
    .replace(/[ＡＢＣＤ？]/g, (c) => 'ABCD?'['ＡＢＣＤ？'.indexOf(c)])
  if (!value || value === '稍后') return { label: '未答', confidence: 'unanswered' }
  if (value === '?') return { label: '不会', confidence: 'unknown' }
  if (value === '跳') return { label: '跳过', confidence: 'self_skipped' }
  const [choice, flag] = value
  if (!choices(question).includes(choice) || (value.length > 1 && value !== choice + '?'))
    return { label: '无效' }
  return { choice, uncertain: !!flag, label: flag ? choice + ' 不确定' : choice }
}

type QuizProps = {
  space: Workbench
  pending: boolean
  study: UseMutateFunction<Workbench, Error, Action>
}

function QuizHelp({ space, pending, study, id }: QuizProps & { id: string }) {
  const [open, setOpen] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const help = useRef<HTMLButtonElement>(null)
  const assistance = useRef<HTMLElement>(null)
  const aid = space.assistance?.[id]
  const item = { batch_token: space.draft!.batch_token, question_id: id }
  return (
    <div className="mt-1">
      {space.doubts?.[id]?.map((note) => (
        <p key={note} className="whitespace-pre-wrap">
          已记录 · {note}
        </p>
      ))}
      <div className="flex flex-wrap gap-2">
        <button ref={trigger} aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? '收起疑问' : '标记疑问'}
        </button>
        {!aid && (
          <button ref={help} aria-expanded={confirm} onClick={() => setConfirm(!confirm)}>
            立即求助
          </button>
        )}
      </div>
      {open && (
        <form
          className="detail"
          onSubmit={(event) => {
            event.preventDefault()
            const doubt = String(new FormData(event.currentTarget).get('doubt')).trim()
            if (!doubt) return
            study(
              { ...item, doubt },
              {
                onSuccess: () => {
                  setOpen(false)
                  trigger.current?.focus()
                },
              },
            )
          }}
        >
          <p>仅在本空间记录，交卷后随本题一起回顾。</p>
          <textarea
            name="doubt"
            aria-label="我的疑问"
            className="mt-2 w-full rounded-lg border bg-white p-3"
            autoFocus
            required
            maxLength={500}
            disabled={pending}
          />
          <button disabled={pending}>留到交卷后</button>
        </form>
      )}
      {(aid || confirm) && (
        <section
          className="detail"
          aria-label={aid ? '本题辅助解析' : '确认辅助练习'}
          aria-live="polite"
          tabIndex={-1}
          ref={assistance}
        >
          {aid ? (
            <>
              <strong>已转为辅助练习 · 本题不计独立正确</strong>
              <p>标准答案 {aid.answer}</p>
              <p>{aid.explanation}</p>
            </>
          ) : (
            <>
              <p>确认后将显示答案与解法。本题不计独立正确，其他题仍可独立作答。此操作无法撤销。</p>
              <div className="flex flex-wrap gap-x-2">
                <button
                  autoFocus
                  disabled={pending}
                  onClick={() => {
                    setConfirm(false)
                    help.current?.focus()
                  }}
                >
                  继续独立作答
                </button>
                <button
                  disabled={pending}
                  onClick={() => {
                    assistance.current?.focus()
                    study({ ...item, confirm_aid: true })
                  }}
                >
                  确认转为辅助练习
                </button>
              </div>
            </>
          )}
        </section>
      )}
    </div>
  )
}

export function Quiz({
  space,
  pending,
  study,
  sheetHost = null,
  onSubmitted,
}: QuizProps & {
  sheetHost?: HTMLElement | null
  onSubmitted?: () => void
}) {
  const { questions } = space
  const [sheet, setSheet] = useState(space.draft?.sheet ?? '')
  const saved = useRef(space.draft!)
  const [status, setStatus] = useState('正在恢复…')
  const syncing = useRef(Promise.resolve())
  const version = useRef(0)
  const [previous, setPrevious] = useState<string>()
  const [conflict, setConflict] = useState(false)
  const [confirmed, setConfirmed] = useState(false)
  const submitButton = useRef<HTMLButtonElement>(null)
  const client = useQueryClient()
  const submit = useMutation({
    networkMode: 'always',
    mutationFn: async () => {
      await syncing.current
      return request<BatchResult>('/' + space.id + '/submissions', 'POST', {
        ...saved.current,
        sheet,
        confirm_submission: true,
        confirm_blanks: confirmed,
      })
    },
    onSuccess: (result) => {
      client.setQueryData(['space', space.id], { ...space, draft: null, quiz_pending: false, result })
      if (result.missing_topics.length) void client.invalidateQueries({ queryKey: ['space', space.id] })
      onSubmitted?.()
    },
  })
  useEffect(() => {
    const initial = version.current
    const memory = unsavedSheet(space.id, saved.current.batch_token)
    if (memory) {
      setSheet(memory.sheet)
      setConflict(memory.revision < saved.current.revision && saved.current.sheet !== memory.sheet)
      setStatus(storageError)
    } else localDraft(space.id)
      .then(async (local) => {
        if (version.current !== initial) return
        const draft = local?.space.draft
        if (local?.pending && draft?.batch_token === saved.current.batch_token) {
          setConflict(draft.revision < saved.current.revision && saved.current.sheet !== draft.sheet)
          setSheet(draft.sheet)
          setStatus(pendingSync)
        } else {
          if (!space.sprint) await localDraft(space.id, { space, pending: false })
          setStatus('已保存')
        }
      })
      .catch(() => setStatus(storageError))
    return () => {
      // A reply from this visit must not replace a later edit after switching spaces.
      version.current++
    }
  }, [space.id])
  const tokens = sheet.split(/\r\n|[,，\r\n]/)
  const answers = questions.map((q, i) => preview(q, tokens[i]))
  const blanks = answers.some((answer) => answer.confidence === 'unanswered')
  const invalid = answers.findIndex((answer) => answer.label === '无效')
  const error =
    tokens.length > questions.length
      ? `第 ${questions.length + 1} 项超出题数`
      : invalid >= 0
        ? `第 ${invalid + 1} 项无法识别`
        : ''

  function edit(value: string, undo = false) {
    setConflict(false)
    setPrevious(undo ? undefined : sheet)
    setSheet(value)
    setConfirmed(false)
    const editNumber = ++version.current
    setStatus('正在保存…')
    const local = localDraft(space.id, {
      space: { ...space, draft: { ...saved.current, sheet: value } },
      pending: true,
    }).then(
      () => true,
      () => false,
    )
    syncing.current = syncing.current
      .then(async () => {
        const stored = await local
        if (version.current !== editNumber) return
        if (!stored) return setStatus(storageError)
        saved.current = await request<DraftSubmission>('/' + space.id + '/draft', 'PUT', {
          ...saved.current,
          sheet: value,
        })
        if (version.current === editNumber) {
          await localDraft(space.id, { space: { ...space, draft: saved.current }, pending: false })
          await client.refetchQueries({
            predicate: ({ queryKey, state }) =>
              state.status === 'error' && (queryKey[0] === 'spaces' || queryKey[0] === 'space'),
          })
          if (version.current === editNumber) setStatus('已保存')
        }
      })
      .catch((error) => {
        if (version.current !== editNumber) return
        const reason = error instanceof TypeError ? '请检查网络连接。' : error.message
        setStatus(pendingSync + reason)
      })
  }

  function pick(index: number, value: string) {
    tokens[index] = value
    edit(tokens.join(','))
  }

  // Keep unsaved edits in this component even when storage is disabled.
  if (space.sprint) return null
  if (status === '正在恢复…') return <p role="status">{status}</p>
  const desktop = window.matchMedia('(min-width: 1100px)').matches
  const sheetNav = (
    <nav className="om-quiz-sheet" aria-label="测验题号">
      <div className="flex justify-between items-center">
        <h2>
          <List aria-hidden />
          答题卡
        </h2>
        <button disabled={submit.isPending || previous === undefined} onClick={() => edit(previous!, true)}>
          撤销
        </button>
      </div>
      <label htmlFor="sheet">批量作答</label>
      <textarea
        id="sheet"
        disabled={submit.isPending || conflict}
        value={sheet}
        maxLength={2048}
        rows={2}
        onChange={(e) => edit(e.target.value)}
        onKeyDown={(event) => {
          if (!desktop || event.key !== 'Enter' || !(event.ctrlKey || event.metaKey)) return
          if (event.shiftKey || event.altKey || event.nativeEvent.isComposing) return
          event.preventDefault()
          if (!event.repeat) submitButton.current?.click()
        }}
      />
      <p role="status" className={status.startsWith('尚未保存') ? 'unsaved' : ''}>
        {status}
      </p>
      {conflict ? (
        <>
          <p role="alert" className="whitespace-pre-wrap wrap-anywhere">
            另一设备已更新，已同步答案为 {saved.current.sheet || '全空'}。请核对后选择。
          </p>
          <button id="sync-action" onClick={() => edit(saved.current.sheet)}>采用已同步答案</button>
          <button onClick={() => edit(sheet)}>保留本机答案并同步</button>
        </>
      ) : (
        status.startsWith('尚未保存') && <button id="sync-action" onClick={() => edit(sheet)}>重试保存</button>
      )}
      <p>用逗号或换行分隔。选项后加 ? 表示不确定，单写 ? 表示不会，跳表示跳过。</p>
      <h3>作答预览 · 点击题号定位</h3>
      {questions.map(({ id }, i) => (
        <a
          key={id}
          aria-label={`第 ${i + 1} 题`}
          aria-describedby={'answer-' + id}
          href={'#' + id}
          className={['未答', '无效'].includes(answers[i].label) ? 'blank' : ''}
        >
          <span>{i + 1}</span>
          <strong id={'answer-' + id}>{answers[i].label}</strong>
        </a>
      ))}
      {error && <p role="alert">{error}</p>}
      {blanks && (
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
          确认留空
        </label>
      )}
      {submit.error && <p role="alert">未收到交卷结果，答案已保留。请再次确认交卷。</p>}
      <button
        ref={submitButton}
        className="primary"
        aria-keyshortcuts={desktop ? 'Control+Enter Meta+Enter' : undefined}
        title={desktop ? 'Ctrl+Enter' : undefined}
        onClick={() => submit.mutate()}
        disabled={pending || submit.isPending || conflict || !!error || (blanks && !confirmed)}
      >
        {submit.isPending ? '正在交卷…' : '确认交卷'}
      </button>
    </nav>
  )
  return (
    <>
      <SyncStatus label="答题卡" status={status} conflict={conflict} local={status.startsWith(pendingSync)} />
      {sheetHost ? createPortal(sheetNav, sheetHost) : sheetNav}
      <article className="om-card" aria-label="学习区">
        <div className="om-card-header">
          <div>
            <div className="eyebrow">自编样题 · {questions.length} 题</div>
            <h1>章节测验</h1>
          </div>
          <button
            onClick={() => study({ study_mode: 'learn_then_test' })}
            disabled={pending || submit.isPending}
          >
            回到讲解
          </button>
        </div>
        {questions.map((question, index) => (
          <fieldset
            className="question"
            disabled={submit.isPending || conflict}
            key={question.id}
            id={question.id}
            tabIndex={-1}
          >
            <legend>
              {index + 1}. {question.prompt}
            </legend>
            {question.options.map((option, i) => {
              const key = choices(question)[i]
              return (
                <label key={option}>
                  <input
                    type="radio"
                    name={question.id}
                    value={key}
                    checked={answers[index].choice === key}
                    onChange={() => pick(index, key)}
                  />
                  {key === option ? key : key + ' · ' + option}
                </label>
              )
            })}
            <span className="eyebrow" aria-live="polite">
              {answers[index].choice ? '已选 ' : '本题 · '}
              {answers[index].label}
            </span>
            <div className="answer-flags">
              <button
                disabled={!answers[index].choice}
                aria-pressed={answers[index].uncertain ?? false}
                onClick={() => pick(index, answers[index].choice! + (answers[index].uncertain ? '' : '?'))}
              >
                不确定
              </button>
              {Object.entries({ 不会: '?', 跳过: '跳', 稍后: '' }).map(([label, value]) => (
                <button
                  key={label}
                  aria-pressed={answers[index].confidence === preview(question, value).confidence}
                  onClick={() => pick(index, value)}
                >
                  {label}
                </button>
              ))}
            </div>
            <QuizHelp space={space} pending={pending} study={study} id={question.id} />
          </fieldset>
        ))}
        <div className="om-card-footer">
          <a href="#sheet" className="inline-flex items-center py-2 text-sm font-medium text-[var(--accent)] underline">
            回到答题卡
          </a>
        </div>
      </article>
    </>
  )
}
