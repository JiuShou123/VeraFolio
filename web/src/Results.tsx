import type React from 'react'
import { useEffect, useRef } from 'react'
import type { Action, BatchResult, Workbench } from './api'
import { AttemptGrade } from './AttemptGrade'
import { Conventions } from './Conventions'
import { localDraft } from './storage'
import { Queue, ReservedSlot } from './Queue'
import { Reading } from './Reading'
import { MissingVariant, Practice, variantLabel } from './Practice'
import { Tutor } from './Tutor'

export const masteryLabels: Record<string, string> = {
  unverified: '未验证',
  needs_remediation: '待补',
  needs_verification: '待独立验证',
  verified_once: '独立正确 1 次',
  provisionally_mastered: '暂时掌握',
  conflict_suspended: '暂停计分',
}

export function masteryBadgeClass(state: string) {
  if (state === 'provisionally_mastered') return 'om-badge om-badge-ok'
  if (state === 'needs_remediation' || state === 'conflict_suspended') return 'om-badge om-badge-err'
  if (state === 'needs_verification') return 'om-badge om-badge-warn'
  if (state === 'verified_once') return 'om-badge om-badge-accent'
  return 'om-badge'
}

function pauseReason(result: BatchResult) {
  return result.conflict?.active ? '原题选项与当前约定不匹配' : '待确认教材约定'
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
      aria-label="交卷摘要"
      tabIndex={-1}
      ref={summaryRef}
    >
      <h2>交卷摘要</h2>
      <div className="om-stat-pair">
        <div className="om-stat-box">
          <div className="om-stat-num">
            {retest.total ? `${retest.passed}/${retest.total}` : '不适用'}
          </div>
          <div className="om-stat-cap">新题独立通过率</div>
        </div>
        <div className="om-stat-box">
          <div className="om-stat-num">
            {right + wrong}/{attempts.length}
          </div>
          <div className="om-stat-cap">有效选项</div>
        </div>
      </div>
      <strong>
        共 {attempts.length} 题，有效选项 {right + wrong} 题
      </strong>
      <p aria-live="polite" className="om-muted-note">
        答对 {right} · 答错 {wrong} · 不会 {unknown} · 跳过 {self_skipped} · 未答 {unanswered}
      </p>
      {suspended > 0 && (
        <p className="om-badge om-badge-err self-start">
          {pauseReason(result)} · 暂停计分 {suspended} 题
        </p>
      )}
      {disputed > 0 && <p className="om-badge om-badge-warn self-start">异议待处理 {disputed} 题</p>}
      <h3>补弱队列</h3>
      {!queue.length && <p className="om-muted-note">本轮暂无待补项</p>}
      {queue.map((topic) => {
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
              {topic} · {result.missing_topics.includes(topic) ? '待补题' : masteryLabels[mastery[topic]]}
            </button>
          )
        return (
          <a
            key={topic}
            href={'#' + attempts[index].question_id}
            onClick={(event) => onJumpToCenter?.(attempts[index].question_id, event)}
          >
            <span>
              第 {index + 1} 题 · {topic}
            </span>
            <strong className={masteryBadgeClass(mastery[topic])}>{masteryLabels[mastery[topic]]}</strong>
          </a>
        )
      })}
      {Object.keys(mastery).length > 0 && (
        <>
          <h3>考点掌握状态</h3>
          <table className="om-mastery-table" aria-label="考点掌握状态">
            <thead>
              <tr>
                <th scope="col">考点</th>
                <th scope="col">状态</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(mastery).map(([topic, state]) => (
                <tr key={topic}>
                  <td>{topic}</td>
                  <td>
                    <span className={masteryBadgeClass(state)}>{masteryLabels[state] ?? state}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      <h3>补弱后新题独立通过率</h3>
      {retest.total ? (
        <>
          <strong>
            独立通过 {retest.passed}/{retest.total}
          </strong>
          <p className="om-muted-note">
            已提供首道新题 {retest.total - retest.missing}/{retest.total}
          </p>
          <p className="om-muted-note">
            未开始 {retest.not_started} · 辅助完成 {retest.assisted} · 缺题 {retest.missing} · 放弃{' '}
            {retest.abandoned} · 未通过 {retest.failed}
          </p>
        </>
      ) : (
        <p className="om-muted-note">不适用</p>
      )}
      <button
        disabled={pending}
        onClick={() => {
          study({ restart_batch: attempts[0].batch_token })
          onJumpToCenter?.()
        }}
      >
        重新作答
      </button>
      <p className="om-muted-note">重复作答原题不增加掌握证据。</p>
    </section>
  )
}

type RecordProps = {
  paused: string
  pending: boolean
  study: (action: Action) => void
}

function HistoryRecord({
  record, independent, ...props
}: RecordProps & { record: BatchResult['retests'][number]; independent?: boolean }) {
  const { attempt, prompt, options, feedback } = record
  return (
    <div className="mt-4">
      <p className="eyebrow">{variantLabel(record, attempt.verification_status)}</p>
      <p>{prompt}</p>
      {independent && <strong>首次独立答对</strong>}
      <p>提示 {attempt.hints_used} 次</p>
      <AttemptGrade attempt={attempt} grade={feedback} options={options} {...props} />
      {feedback && !feedback.disputed && <p>{feedback.explanation}</p>}
      {feedback && <Reading citation={feedback.citation} />}
    </div>
  )
}

export function PersonalHistory({ space, pending, study }: Omit<RecordProps, 'paused'> & { space: Workbench }) {
  if (!space.personal_history?.length || !space.personal_summary) return null
  const { mastery } = space.personal_summary
  return (
    <details className="om-card">
      <summary>查看个人作答记录</summary>
      <section aria-label="个人作答记录">
        {space.personal_history.map(record => {
          const { batch_token, question_id, topic } = record.attempt
          const state = mastery[topic]
          return (
            <div className="review" key={batch_token + question_id}>
              <h2>{topic} <span className={masteryBadgeClass(state)}>{masteryLabels[state]}</span></h2>
              <HistoryRecord record={record} pending={pending} study={study} paused="待核对约定" />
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
  const { attempts, summary, feedback } = result
  const round = attempts[0].batch_token
  const prior = result.retests.filter(({ attempt }) => attempt.round_token !== round)
  const card = space.practice
  const { queue, mastery } = summary
  const paused = pauseReason(result)
  const recordProps = { paused, pending, study }
  useEffect(() => {
    void localDraft(space.id, null).catch(() => {})
  }, [space.id, round])

  if (card) {
    return <Practice key={card.batch_token} card={card} space={space} study={study} pending={pending} />
  }

  return (
    <article className="om-card" aria-label="学习区">
      <div className="om-card-header">
        <div>
          <div className="eyebrow">{space.material_space ? '个人题库' : '自编样题'} · 已交卷</div>
          <h1>逐题回顾</h1>
        </div>
        <button onClick={() => study({ study_mode: 'learn_then_test' })} disabled={pending}>
          回到讲解
        </button>
      </div>
      {result.deleted_source_topics.map((topic) => (
        <p className="om-badge om-badge-warn self-start" key={topic}>
          {topic} · 题源已删除
        </p>
      ))}
      {result.conflict && <Conventions conflict={result.conflict} pending={pending} study={study} />}
      {prior.length > 0 && (
        <details>
          <summary>查看往期变式（{prior.length} 次）</summary>
          {prior.map(record => (
            <section key={record.attempt.batch_token} role="group" aria-label="往期变式" className="review">
              <h2>{record.attempt.topic}</h2>
              <HistoryRecord record={record} {...recordProps} />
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
          <section className="review" key={attempt.question_id} id={attempt.question_id} tabIndex={-1}>
            <h2>
              第 {i + 1} 题 · {attempt.topic}
              <span className={masteryBadgeClass(mastery[attempt.topic])}>{masteryLabels[mastery[attempt.topic]]}</span>
            </h2>
            <p>{question.prompt}</p>
            {result.doubts?.[question.id]?.map((note) => (
              <div key={note} className="grid gap-2">
                <p className="whitespace-pre-wrap">
                  <strong>交卷前的疑问</strong> · {note}
                </p>
                {space.tutor_available && <Tutor space={space} doubt={note} />}
              </div>
            ))}
            <AttemptGrade
              attempt={attempt}
              grade={grade}
              options={question.options}
              paused={paused}
              pending={pending}
              study={study}
            />
            {grade && <p>{grade.explanation}</p>}
            {grade?.diagram_type === 'reserved_slot' && (
              <ReservedSlot tail={result.conflict?.active === 'tail'} />
            )}
            {grade?.diagram_type === 'circular_queue' && result.diagram && (
              <>
                <details>
                  <summary>查看下标回绕图</summary>
                  <Queue key={result.conflict?.active} {...result.diagram} />
                </details>
                <details>
                  <summary>取模前加 N 的作用</summary>
                  <p>
                    跨越下标 0 时，rear 与 front 的差可能为负。取模前加 N 可使差值非负，且不改变对 N 取模的结果。
                  </p>
                </details>
              </>
            )}
            {grade && <Reading citation={grade.citation} />}
            {previous.length > 0 && (
              <details>
                <summary>查看往期作答（{previous.length} 次）</summary>
                {previous.map((p, index) => (
                  <section
                    className="mt-3"
                    role="group"
                    aria-label="往期作答"
                    key={p.attempt.batch_token}
                  >
                    <h3>第 {index + 1} 次作答</h3>
                    <p>{p.prompt}</p>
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
                <summary>{mastered ? '展开两次独立正确记录' : '查看复测记录'}</summary>
                <section aria-label={mastered ? '掌握证据' : '复测记录'}>
                  {mastered && evidence.some(e => e.batch_token === round && e.question_id === question.id) && (
                    <div className="mt-4">
                      <p>{question.prompt}</p>
                      <strong>首次独立答对</strong>
                      <AttemptGrade attempt={attempt} grade={grade} options={question.options} {...recordProps} />
                    </div>
                  )}
                  {shown.map(record => (
                    <HistoryRecord key={record.attempt.batch_token} record={record}
                      independent={independent(record)} {...recordProps} />
                  ))}
                </section>
              </details>
            )}
            {other.length > 0 && (
              <details>
                <summary>查看其他复测记录</summary>
                <section aria-label="其他复测记录">
                  {other.map(record => (
                    <HistoryRecord key={record.attempt.batch_token} record={record} {...recordProps} />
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
                继续作答 · {topic}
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
                  补弱 · {topic}
                </button>
              ))
            )}
          </section>
        )
      })}
    </article>
  )
}
