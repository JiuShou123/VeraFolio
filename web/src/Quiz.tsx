import { Scratchpad } from './Ink'
import { useLanguage, type Translate } from './language'
import { useMutation, useQueryClient, type UseMutateFunction } from '@tanstack/react-query'
import { List } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  choiceKeys,
  request,
  type Action,
  type BatchResult,
  type DraftSubmission,
  type Question,
  type Workbench,
} from './api'
import { localDraft, server, unsavedSheet } from './storage'
import { WidgetText } from './Tutor'
import { parseAnswer } from './ledger'
import { saveMessage, type SaveStatus, SyncStatus } from './Privacy'

function preview(t: Translate, question: Question, raw = '') {
  const answer = parseAnswer(raw, choiceKeys(question.options))
  if (!answer) return { invalid: true, label: t('无效', 'Invalid') }
  const { choice, confidence } = answer
  if (!choice) return { confidence, label: confidence === 'unknown' ? t('不会', 'Unsure how') : confidence === 'self_skipped' ? t('跳过', 'Skipped') : t('未答', 'Unanswered') }
  const uncertain = confidence === 'uncertain'
  return { choice, uncertain, label: uncertain ? choice + t(' 不确定', ' (unsure)') : choice }
}

type QuizProps = {
  space: Workbench
  pending: boolean
  study: UseMutateFunction<Workbench, Error, Action>
}

function QuizHelp({ space, pending, study, id }: QuizProps & { id: string }) {
  const { t } = useLanguage()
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
          {t('已记录 ·', 'Saved ·')} {note}
        </p>
      ))}
      <div className="flex flex-wrap gap-2">
        <button ref={trigger} aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? t('收起疑问', 'Close note') : t('标记疑问', 'Note a question')}
        </button>
        {!aid && (
          <button ref={help} aria-expanded={confirm} onClick={() => setConfirm(!confirm)}>
            {t('请求解答', 'Show solution')}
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
          <p>{t('疑问仅保存在当前学习空间，交卷后可随题查看。', 'This note stays in this space. Review it with the question after submission.')}</p>
          <textarea
            name="doubt"
            aria-label={t('本题疑问', 'Question note')}
            className="mt-2 w-full rounded-lg border bg-white p-3"
            autoFocus
            required
            maxLength={500}
            disabled={pending}
          />
          <button disabled={pending}>{t('保存疑问', 'Save note')}</button>
        </form>
      )}
      {(aid || confirm) && (
        <section
          className="detail"
          aria-label={aid ? t('本题辅助解析', 'Assisted solution') : t('确认辅助练习', 'Confirm assisted practice')}
          aria-live="polite"
          tabIndex={-1}
          ref={assistance}
        >
          {aid ? (
            <>
              <strong>{t('已转为辅助练习 · 本题不计入掌握证据', 'Assisted practice · Excluded from mastery evidence')}</strong>
              <p>{t('标准答案', 'Answer key')} {aid.answer}</p>
              <WidgetText text={aid.explanation} space={space} />
            </>
          ) : (
            <>
              <p>{t('确认后将显示答案与解法，操作不可撤销。本题不计入掌握证据，其他题仍可独立作答。', 'Revealing the answer and solution cannot be undone. This question will no longer count toward mastery. You can still solve the others independently.')}</p>
              <div className="flex flex-wrap gap-x-2">
                <button
                  autoFocus
                  disabled={pending}
                  onClick={() => {
                    setConfirm(false)
                    help.current?.focus()
                  }}
                >
                  {t('继续独立作答', 'Keep solving')}
                </button>
                <button
                  disabled={pending}
                  onClick={() => {
                    assistance.current?.focus()
                    study({ ...item, confirm_aid: true })
                  }}
                >
                  {t('确认转为辅助练习', 'Start assisted practice')}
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
  const { t } = useLanguage()
  const { questions } = space
  const [sheet, setSheet] = useState(space.draft?.sheet ?? '')
  const saved = useRef(space.draft!)
  const [status, setStatus] = useState<SaveStatus>('restoring')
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
      setStatus({ local: false })
    } else localDraft(space.id)
      .then(async (local) => {
        if (version.current !== initial) return
        const draft = local?.space.draft
        if (local?.pending && draft?.batch_token === saved.current.batch_token) {
          setConflict(draft.revision < saved.current.revision && saved.current.sheet !== draft.sheet)
          setSheet(draft.sheet)
          setStatus({ local: true })
        } else {
          if (!space.sprint) await localDraft(space.id, { space, pending: false })
          setStatus('saved')
        }
      })
      .catch(() => setStatus({ local: false }))
    return () => {
      // A reply from this visit must not replace a later edit after switching spaces.
      version.current++
    }
  }, [space.id])
  const tokens = sheet.split(/\r\n|[,，\r\n]/)
  const answers = questions.map((q, i) => preview(t, q, tokens[i]))
  const blanks = answers.some((answer) => answer.confidence === 'unanswered')
  const invalid = answers.findIndex((answer) => answer.invalid)
  const error =
    tokens.length > questions.length
      ? t(`第 ${questions.length + 1} 项超出题数`, `Entry ${questions.length + 1} exceeds the question count`)
      : invalid >= 0
        ? t(`第 ${invalid + 1} 项无法识别`, `Invalid entry at position ${invalid + 1}`)
        : ''

  function edit(value: string, undo = false) {
    setConflict(false)
    setPrevious(undo ? undefined : sheet)
    setSheet(value)
    setConfirmed(false)
    const editNumber = ++version.current
    setStatus('saving')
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
        if (!stored) return setStatus({ local: false })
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
          if (version.current === editNumber) setStatus('saved')
        }
      })
      .catch((error) => {
        if (version.current !== editNumber) return
        const reason = error instanceof TypeError ? t('请检查网络连接。', 'Check your connection.') : error.message
        setStatus({ local: !!server, reason })
      })
  }

  function pick(index: number, value: string) {
    tokens[index] = value
    edit(tokens.join(','))
  }

  // Keep unsaved edits in this component even when storage is disabled.
  if (space.sprint) return null
  if (status === 'restoring') return <p role="status">{saveMessage(t, status)}</p>
  const desktop = window.matchMedia('(min-width: 1100px)').matches
  const sheetNav = (
    <nav className="om-quiz-sheet" aria-label={t('测验题号', 'Quiz questions')}>
      <div className="flex justify-between items-center">
        <h2>
          <List aria-hidden />
          {t('批量答题卡', 'Answer sheet')}
        </h2>
        <button disabled={submit.isPending || previous === undefined} onClick={() => edit(previous!, true)}>
          {t('撤销', 'Undo')}
        </button>
      </div>
      <label htmlFor="sheet">{t('批量作答', 'Batch answers')}</label>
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
      <p role="status" className={typeof status === 'object' ? 'unsaved' : ''}>
        {saveMessage(t, status)}
      </p>
      {conflict ? (
        <>
          <p role="alert" className="whitespace-pre-wrap wrap-anywhere">
            {t('另一设备已更新答案。已同步的作答为', 'Another device changed your answers. Synced answers ·')} {saved.current.sheet || t('全部未答', 'All unanswered')}{t('。请核对后选择保留的版本。', '. Choose which version to keep.')}
          </p>
          <button id="sync-action" onClick={() => edit(saved.current.sheet)}>{t('采用已同步答案', 'Use synced answers')}</button>
          <button onClick={() => edit(sheet)}>{t('保留本机答案并同步', 'Sync local answers')}</button>
        </>
      ) : (
        typeof status === 'object' && <button id="sync-action" onClick={() => edit(sheet)}>{t('重试保存', 'Retry save')}</button>
      )}
      <p>{t('答案用逗号或换行分隔。选项后加 ? 表示不确定，单独输入 ? 表示不会，输入「跳」表示自评跳过。', 'Separate answers with commas or line breaks. Add ? after a choice if unsure. Use ? alone for unknown or 跳 to skip.')}</p>
      <h3>{t('作答预览 · 选择题号定位', 'Preview · Select a number to jump')}</h3>
      {questions.map(({ id }, i) => (
        <a
          key={id}
          aria-label={t(`第 ${i + 1} 题`, `Question ${i + 1}`)}
          aria-describedby={'answer-' + id}
          href={'#' + id}
          className={answers[i].invalid || answers[i].confidence === 'unanswered' ? 'blank' : ''}
        >
          <span>{i + 1}</span>
          <strong id={'answer-' + id}>{answers[i].label}</strong>
        </a>
      ))}
      {error && <p role="alert">{error}</p>}
      {blanks && (
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
          {t('确认留空', 'Leave unanswered')}
        </label>
      )}
      {submit.error && <p role="alert">{t('未收到交卷结果，答案已保留。请再次确认交卷。', 'No results received. Your answers are saved. Submit again.')}</p>}
      <button
        ref={submitButton}
        className="primary"
        aria-keyshortcuts={desktop ? 'Control+Enter Meta+Enter' : undefined}
        title={desktop ? 'Ctrl+Enter' : undefined}
        onClick={() => submit.mutate()}
        disabled={pending || submit.isPending || conflict || !!error || (blanks && !confirmed)}
      >
        {submit.isPending ? t('正在交卷…', 'Submitting…') : t('确认交卷', 'Submit quiz')}
      </button>
    </nav>
  )
  return (
    <>
      <SyncStatus label={t('答题卡', 'Answer sheet')} status={status} conflict={conflict} />
      {sheetHost ? createPortal(sheetNav, sheetHost) : sheetNav}
      <article className="om-card" aria-label={t('学习区', 'Study area')}>
        <div className="om-card-header">
          <div>
            <div className="eyebrow">{space.material_space ? t('个人题库', 'My question bank') : t('自编样题', 'Sample questions')} · {questions.length} {t('题', questions.length === 1 ? 'question' : 'questions')}</div>
            <h1>{t('章节测验', 'Chapter quiz')}</h1>
          </div>
          <button
            onClick={() => study({ study_mode: 'learn_then_test' })}
            disabled={pending || submit.isPending}
          >
            {t('回到讲解', 'Return to lesson')}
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
            {question.verification_status && question.verification_status !== 'curated' &&
              <span className="om-badge">{question.verification_status === 'unverified'
                ? t('未核验 · 仅供练习', 'Unverified · Practice only')
                : question.verification_status === 'user_confirmed'
                  ? t('自行确认', 'User confirmed') : t('规则核验通过', 'Rule verified')}</span>}
            {question.options.map((option, i) => {
              const key = choiceKeys(question.options)[i]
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
              {answers[index].choice ? t('已选 ', 'Selected ') : t('本题 · ', 'Answer · ')}
              {answers[index].label}
            </span>
            <div className="answer-flags">
              <button
                disabled={!answers[index].choice}
                aria-pressed={answers[index].uncertain ?? false}
                onClick={() => pick(index, answers[index].choice! + (answers[index].uncertain ? '' : '?'))}
              >
                {t('不确定', 'Unsure')}
              </button>
              {[[t('不会', 'Unsure how'), '?'], [t('跳过', 'Skipped'), '跳'], [t('稍后', 'Later'), '']].map(([label, value]) => (
                <button
                  key={value}
                  aria-pressed={answers[index].confidence === preview(t, question, value).confidence}
                  onClick={() => pick(index, value)}
                >
                  {label}
                </button>
              ))}
            </div>
            <Scratchpad question={question} />
            <QuizHelp space={space} pending={pending} study={study} id={question.id} />
          </fieldset>
        ))}
        <div className="om-card-footer">
          <a href="#sheet" className="inline-flex items-center py-2 text-sm font-medium text-[var(--accent)] underline">
            {t('回到答题卡', 'Back to answer sheet')}
          </a>
        </div>
      </article>
    </>
  )
}
