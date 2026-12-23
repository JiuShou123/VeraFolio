import { Scratchpad } from './Ink'
import { useLanguage, type Translate } from './language'
import type React from 'react'
import { useEffect, useRef } from 'react'
import type { Action, BatchResult, Workbench } from './api'
import { AttemptGrade } from './AttemptGrade'
import { Conventions } from './Conventions'
import { localDraft } from './storage'
import { Queue, ReservedSlot } from './Queue'
import { Reading } from './Reading'
import { MissingVariant, Practice, variantLabel } from './Practice'
import { Tutor, WidgetText } from './Tutor'

export function masteryLabel(t: Translate, state: string) {
  const labels: Record<string, string> = {
    unverified: t('未验证', 'Unverified'),
    needs_remediation: t('待补', 'Needs review'),
    needs_verification: t('待独立验证', 'Needs independent retest'),
    verified_once: t('独立正确 1 次', 'One independent pass'),
    provisionally_mastered: t('暂时掌握', 'Provisional mastery'),
    conflict_suspended: t('暂停计分', 'Scoring paused'),
  }
  return labels[state] ?? state
}

export function masteryBadgeClass(state: string) {
  if (state === 'provisionally_mastered') return 'om-badge om-badge-ok'
  if (state === 'needs_remediation' || state === 'conflict_suspended') return 'om-badge om-badge-err'
  if (state === 'needs_verification') return 'om-badge om-badge-warn'
  if (state === 'verified_once') return 'om-badge om-badge-accent'
  return 'om-badge'
}

function pauseReason(t: Translate, result: BatchResult) {
  return result.conflict?.active ? t('原题选项与当前约定不匹配', 'Original choices conflict with the active convention') : t('待确认教材约定', 'Confirm the textbook convention')
}

export function ResultsLedger({
  space,
  result,
  pending,
  study,
  autoFocusSummary = false,
  onSummaryFocused,
  onJumpToCenter,
}: {
  space: Workbench
  result: BatchResult
  pending: boolean
  study: (action: Action) => void
  autoFocusSummary?: boolean
  onSummaryFocused?: () => void
  onJumpToCenter?: (targetId?: string, event?: React.MouseEvent) => void
}) {
  const { t } = useLanguage()
  const { attempts, summary, feedback } = result
  const card = space.practice
  const summaryRef = useRef<HTMLElement>(null)
  const { counts, queue, mastery, retest } = summary
  const { right = 0, wrong = 0, unknown = 0, self_skipped = 0, unanswered = 0 } = counts
  const suspended = feedback.filter((item) => !item).length
  const disputed = feedback.filter((item) => item?.disputed).length
  useEffect(() => {
    if (!autoFocusSummary || card) return
    summaryRef.current?.focus()
    onSummaryFocused?.()
  }, [autoFocusSummary, card, onSummaryFocused])

  return (
    <section
      className="om-panel-card om-ledger-summary"
      aria-label={t('交卷摘要', 'Submission summary')}
      tabIndex={-1}
      ref={summaryRef}
    >
      <h2>{t('交卷摘要', 'Submission summary')}</h2>
      <div className="om-stat-pair">
        <div className="om-stat-box">
          <div className="om-stat-num">
            {retest.total ? `${retest.passed}/${retest.total}` : t('不适用', 'N/A')}
          </div>
          <div className="om-stat-cap">{t('新题独立通过率', 'Independent retest pass rate')}</div>
        </div>
        <div className="om-stat-box">
          <div className="om-stat-num">
            {right + wrong}/{attempts.length}
          </div>
          <div className="om-stat-cap">{t('有效选项', 'Valid choices')}</div>
        </div>
      </div>
      <strong>
        {t(`共 ${attempts.length} 题，有效选项 ${right + wrong} 题`, `${right + wrong} of ${attempts.length} questions answered`)}
      </strong>
      <p aria-live="polite" className="om-muted-note">
        {t('答对', 'Correct')} {right} {t('· 答错', '· Incorrect')} {wrong} {t('· 不会', '· Unknown')} {unknown} {t('· 跳过', '· Skipped')} {self_skipped} {t('· 未答', '· Unanswered')} {unanswered}
      </p>
      {suspended > 0 && (
        <p className="om-badge om-badge-err self-start">
          {pauseReason(t, result)} · {t(`暂停计分 ${suspended} 题`, `Scoring paused · ${suspended}`)}
        </p>
      )}
      {disputed > 0 && <p className="om-badge om-badge-warn self-start">{t(`异议待处理 ${disputed} 题`, `Disputes pending · ${disputed}`)}</p>}
      <h3>{t('补弱队列', 'Review queue')}</h3>
      {!queue.length && <p className="om-muted-note">{t('本轮暂无待补项', 'Nothing to review this round')}</p>}
      {queue.map((topic, priority) => {
        const index = attempts.findIndex((a) => a.topic === topic)
        if (card)
          return (
            <button
              key={topic}
              disabled={pending || result.missing_topics.includes(topic)}
              onClick={() => {
                study({ practice: topic, round_token: card.round_token })
                onJumpToCenter?.()
              }}
            >
              {topic} · {result.missing_topics.includes(topic) ? t('待补题', 'Needs questions') : masteryLabel(t, mastery[topic])}
            </button>
          )
        return (
          <a
            key={topic}
            href={'#' + attempts[index].question_id}
            onClick={(event) => onJumpToCenter?.(attempts[index].question_id, event)}
          >
            <span>
              {priority === 0 && t('先回顾', 'Review ')}
              {t(`第 ${index + 1} 题`, `Question ${index + 1}`)} · {topic}
            </span>
            <strong className={masteryBadgeClass(mastery[topic])}>{masteryLabel(t, mastery[topic])}</strong>
          </a>
        )
      })}
      {Object.keys(mastery).length > 0 && (
        <>
          <h3>{t('考点掌握状态', 'Topic mastery')}</h3>
          <table className="om-mastery-table" aria-label={t('考点掌握状态', 'Topic mastery')}>
            <thead>
              <tr>
                <th scope="col">{t('考点', 'Topic')}</th>
                <th scope="col">{t('状态', 'Status')}</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(mastery).map(([topic, state]) => (
                <tr key={topic}>
                  <td>{topic}</td>
                  <td>
                    <span className={masteryBadgeClass(state)}>{masteryLabel(t, state)}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      <h3>{t('补弱后新题独立通过率', 'Independent retest pass rate after review')}</h3>
      {retest.total ? (
        <>
          <strong>
            {t('独立通过', 'Passed independently')} {retest.passed}/{retest.total}
          </strong>
          <p className="om-muted-note">
            {t('已提供首道新题', 'First new question available')} {retest.total - retest.missing}/{retest.total}
          </p>
          <p className="om-muted-note">
            {t('未开始', 'Not started')} {retest.not_started} {t('· 辅助完成', '· Assisted')} {retest.assisted} {t('· 缺题', '· Unavailable')} {retest.missing} {t('· 放弃', '· Abandoned')}{' '}
            {retest.abandoned} {t('· 未通过', '· Failed')} {retest.failed}
          </p>
        </>
      ) : (
        <p className="om-muted-note">{t('不适用', 'N/A')}</p>
      )}
      <button
        disabled={pending}
        onClick={() => {
          study({ restart_batch: attempts[0].batch_token })
          onJumpToCenter?.()
        }}
      >
        {t('重新作答', 'Retake quiz')}
      </button>
      <p className="om-muted-note">{t('重复作答原题不增加掌握证据。', 'Repeating a question adds no mastery evidence.')}</p>
    </section>
  )
}

type RecordProps = {
  paused: string
  pending: boolean
  study: (action: Action) => void
}

function HistoryRecord({
  record, space, independent, ...props
}: RecordProps & { space: Workbench; record: BatchResult['retests'][number]; independent?: boolean }) {
  const { t } = useLanguage()
  const { attempt, prompt, options, feedback } = record
  return (
    <div className="mt-4">
      <p className="eyebrow">{variantLabel(t, record, attempt.verification_status)}</p>
      <p>{prompt}</p>
      <Scratchpad question={{id:attempt.question_id,prompt}} />
      {independent && <strong>{t('首次独立答对', 'First independent pass')}</strong>}
      <p>{t(`提示 ${attempt.hints_used} 次`, `Hints used · ${attempt.hints_used}`)}</p>
      <AttemptGrade attempt={attempt} grade={feedback} options={options} {...props} />
      {feedback && !feedback.disputed && <WidgetText text={feedback.explanation} space={space} />}
      {feedback && <Reading citation={feedback.citation} />}
    </div>
  )
}

export function PersonalHistory({ space, pending, study }: Omit<RecordProps, 'paused'> & { space: Workbench }) {
  const { t } = useLanguage()
  if (!space.personal_history?.length || !space.personal_summary) return null
  const { mastery } = space.personal_summary
  return (
    <details className="om-card">
      <summary>{t('查看个人作答记录', 'View my attempts')}</summary>
      <section aria-label={t('个人作答记录', 'My attempts')}>
        {space.personal_history.map(record => {
          const { batch_token, question_id, topic } = record.attempt
          const state = mastery[topic]
          return (
            <div className="review" key={batch_token + question_id}>
              <h2>{topic} <span className={masteryBadgeClass(state)}>{masteryLabel(t, state)}</span></h2>
              <HistoryRecord space={space} record={record} pending={pending} study={study} paused={t('待核对约定', 'Check convention')} />
            </div>
          )
        })}
      </section>
    </details>
  )
}

export function ResultsReview({
  space,
  result,
  pending,
  study,
}: {
  space: Workbench
  result: BatchResult
  pending: boolean
  study: (action: Action) => void
}) {
  const { t } = useLanguage()
  const { attempts, summary, feedback } = result
  const round = attempts[0].batch_token
  const prior = result.retests.filter(({ attempt }) => attempt.round_token !== round)
  const card = space.practice
  const { queue, mastery } = summary
  const paused = pauseReason(t, result)
  const recordProps = { paused, pending, study }
  useEffect(() => {
    void localDraft(space.id, null).catch(() => {})
  }, [space.id, round])

  if (card) {
    return <Practice key={card.batch_token} card={card} space={space} study={study} pending={pending} />
  }

  return (
    <article className="om-card" aria-label={t('学习区', 'Study area')}>
      <div className="om-card-header">
        <div>
          <div className="eyebrow">{space.material_space ? t('个人题库', 'My question bank') : t('自编样题', 'Sample questions')} {t('· 已交卷', '· Submitted')}</div>
          <h1>{t('逐题回顾', 'Review answers')}</h1>
        </div>
        <button onClick={() => study({ study_mode: 'learn_then_test' })} disabled={pending}>
          {t('回到讲解', 'Return to lesson')}
        </button>
      </div>
      {result.deleted_source_topics.map((topic) => (
        <p className="om-badge om-badge-warn self-start" key={topic}>
          {topic} {t('· 题源已删除', '· Source removed')}
        </p>
      ))}
      {result.conflict && <Conventions conflict={result.conflict} pending={pending} study={study} />}
      {prior.length > 0 && (
        <details>
          <summary>{t('查看往期变式（', 'Previous variants (')}{prior.length} {t('次）', ')')}</summary>
          {prior.map(record => (
            <section key={record.attempt.batch_token} role="group" aria-label={t('往期变式', 'Previous variant')} className="review">
              <h2>{record.attempt.topic}</h2>
              <HistoryRecord space={space} record={record} {...recordProps} />
            </section>
          ))}
        </details>
      )}
      {attempts.map((attempt, i) => {
        const question = space.questions[i]
        const grade = feedback[i]
        const { topic } = attempt
        const records = result.retests.filter(
          (r) => r.attempt.topic === topic && r.attempt.round_token === round,
        )
        const evidence = summary.evidence[topic] ?? []
        const mastered = mastery[topic] === 'provisionally_mastered'
        const independent = ({ attempt }: BatchResult['retests'][number]) =>
          evidence.some(e => e.batch_token === attempt.batch_token && e.question_id === attempt.question_id)
        const shown = mastered ? records.filter(independent) : records
        const other = mastered ? records.filter(record => !independent(record)) : []
        const resume = space.pending_retests.includes(topic) && !queue.includes(topic)
        const needsRetest =
          queue.includes(topic) ||
          (records.length > 0 && mastery[topic] === 'verified_once' && !summary.skipped.includes(topic))
        const previous = result.previous.filter(
          (p) => p.attempt.question_id === attempt.question_id && p.attempt.topic === attempt.topic,
        )
        return (
          <section className="review" key={attempt.question_id} id={attempt.question_id} tabIndex={-1} aria-labelledby={'attempt-' + i}>
            <h2 id={'attempt-' + i}>
              {t(`第 ${i + 1} 题`, `Question ${i + 1}`)} · {attempt.topic}
              <span className={masteryBadgeClass(mastery[attempt.topic])}>{masteryLabel(t, mastery[attempt.topic])}</span>
            </h2>
            <p>{question.prompt}</p>
            <AttemptGrade
              attempt={attempt}
              grade={grade}
              options={question.options}
              paused={paused}
              pending={pending}
              study={study}
            />
            {result.doubts?.[question.id]?.map((note) => (
              <div key={note} className="grid gap-2">
                <p className="whitespace-pre-wrap">
                  <strong>{t('交卷前的疑问', 'Note before submission')}</strong> · {note}
                </p>
                {space.tutor_available && <Tutor space={space} doubt={note} />}
              </div>
            ))}
            {grade && <WidgetText text={grade.explanation} space={space} />}
            {grade?.diagram_type === 'reserved_slot' && (
              <ReservedSlot tail={result.conflict?.active === 'tail'} />
            )}
            {grade?.diagram_type === 'circular_queue' && result.diagram && (
              <>
                <details>
                  <summary>{t('查看下标回绕图', 'Show index wraparound')}</summary>
                  <Queue key={result.conflict?.active} {...result.diagram} />
                </details>
                <details>
                  <summary>{t('取模前加 N 的作用', 'Why add N before taking the remainder?')}</summary>
                  <p>
                    {t('跨越下标 0 时，rear 与 front 的差可能为负。取模前加 N 可使差值非负，且不改变对 N 取模的结果。', 'When the index wraps past 0, rear minus front can be negative. Adding N makes it nonnegative without changing the result modulo N.')}
                  </p>
                </details>
              </>
            )}
            {grade && <Reading citation={grade.citation} />}
            {previous.length > 0 && (
              <details>
                <summary>{t('查看往期作答（', 'Previous attempts (')}{previous.length} {t('次）', ')')}</summary>
                {previous.map((p, index) => (
                  <section
                    className="mt-3"
                    role="group"
                    aria-label={t('往期作答', 'Previous attempt')}
                    key={p.attempt.batch_token}
                  >
                    <h3>{t(`第 ${index + 1} 次作答`, `Attempt ${index + 1}`)}</h3>
                    <p>{p.prompt}</p>
                    <Scratchpad question={{id:p.attempt.question_id,prompt:p.prompt}} />
                    <AttemptGrade
                      attempt={p.attempt}
                      grade={p.feedback}
                      options={p.options}
                      paused={paused}
                      pending={pending}
                      study={study}
                    />
                  </section>
                ))}
              </details>
            )}
            {records.length > 0 && (
              <details>
                <summary>{mastered ? t('展开两次独立正确记录', 'Show both independent passes') : t('查看复测记录', 'View retests')}</summary>
                <section aria-label={mastered ? t('掌握证据', 'Mastery evidence') : t('复测记录', 'Retest history')}>
                  {mastered && evidence.some(e => e.batch_token === round && e.question_id === question.id) && (
                    <div className="mt-4">
                      <p>{question.prompt}</p>
                      <strong>{t('首次独立答对', 'First independent pass')}</strong>
                      <AttemptGrade attempt={attempt} grade={grade} options={question.options} {...recordProps} />
                    </div>
                  )}
                  {shown.map(record => (
                    <HistoryRecord space={space} key={record.attempt.batch_token} record={record}
                      independent={independent(record)} {...recordProps} />
                  ))}
                </section>
              </details>
            )}
            {other.length > 0 && (
              <details>
                <summary>{t('查看其他复测记录', 'View other retests')}</summary>
                <section aria-label={t('其他复测记录', 'Other retests')}>
                  {other.map(record => (
                    <HistoryRecord space={space} key={record.attempt.batch_token} record={record} {...recordProps} />
                  ))}
                </section>
              </details>
            )}
            {resume ? (
              <button
                className="self-start"
                disabled={pending}
                onClick={() => study({ practice: topic, round_token: round })}
              >
                {t('继续作答 ·', 'Resume ·')} {topic}
              </button>
            ) : (
              needsRetest &&
              (result.missing_topics.includes(topic) ? (
                <MissingVariant topic={topic} space={space} pending={pending} study={study} />
              ) : (
                <button
                  className="primary self-start"
                  disabled={pending}
                  onClick={() => study({ practice: topic, round_token: attempt.batch_token })}
                >
                  {t('补弱 ·', 'Review ·')} {topic}
                </button>
              ))
            )}
            <Scratchpad question={question} />
          </section>
        )
      })}
    </article>
  )
}
