import { useEffect, useRef } from 'react'
import type { Action, Attempt, BatchResult, Grade, Workbench } from './api'
import { Conventions } from './Conventions'
import { localDraft } from './drafts'
import { Queue } from './Queue'
import { Reading } from './Reading'

const states: Record<string, string> = {
  unverified: '未验证',
  needs_remediation: '待补',
  needs_verification: '待独立验证',
  verified_once: '独立正确 1 次',
  provisionally_mastered: '暂时掌握',
  conflict_suspended: '暂停计分',
}

function outcome(attempt: Attempt, grade: Grade) {
  if (grade.disputed) return '异议处理中，暂不计分'
  if (attempt.confidence === 'unknown') return '不会'
  if (attempt.confidence === 'self_skipped') return '跳过'
  if (attempt.confidence === 'unanswered') return '未答'
  if (!grade.correct) return '答错'
  return attempt.confidence === 'uncertain' ? '答对但不确定' : '答对'
}

function AttemptGrade({
  attempt,
  grade,
  options,
  paused,
  pending,
  study,
}: {
  attempt: Attempt
  grade: Grade | null
  options: string[]
  paused: string
  pending: boolean
  study: (action: Action) => void
}) {
  const { batch_token, question_id, choice, correct } = attempt
  const option = (key: string) => key + ' · ' + options['ABCD'.indexOf(key)]
  return (
    <div className="detail wrap-anywhere">
      <strong aria-live="polite">{grade ? outcome(attempt, grade) : paused + '，暂停计分'}</strong>
      {choice && <p>你的选择 {option(choice)}</p>}
      {grade && <p>标准答案 {option(grade.answer)}</p>}
      {choice && grade && (
        <>
          {(correct !== grade.correct || grade.corrections.length > 0) && (
            <p>交卷时{correct === null ? '未判分' : correct ? '判为答对' : '判为答错'}</p>
          )}
          {grade.corrections.length > 0 && <p>答案更正记录 {grade.corrections.join(' → ')}</p>}
          <button
            disabled={pending}
            onClick={() => study({ batch_token, question_id, disputed: !grade.disputed })}
          >
            {grade.disputed ? '撤回异议' : '提出异议'}
          </button>
          {grade.disputed && (
            <form
              className="mt-4"
              onSubmit={(event) => {
                event.preventDefault()
                const corrected_answer = String(new FormData(event.currentTarget).get('answer'))
                study({ batch_token, question_id, disputed: false, corrected_answer })
              }}
            >
              <label>
                更正答案
                <select
                  className="mt-2 block min-h-11 w-full rounded-lg border bg-white px-2"
                  name="answer"
                  defaultValue=""
                  disabled={pending}
                  required
                >
                  <option value="" disabled>
                    选择核对后的答案
                  </option>
                  {[...'ABCD']
                    .filter((key) => key !== grade.answer)
                    .map((key) => (
                      <option key={key} value={key}>
                        {option(key)}
                      </option>
                    ))}
                </select>
              </label>
              <p>将按新答案重算本空间同一约定下的这道题，保留原作答。</p>
              <button className="primary" disabled={pending}>
                确认更正
              </button>
            </form>
          )}
        </>
      )}
    </div>
  )
}

export function Results({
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
  const { counts, queue, mastery, retest } = summary
  const { right = 0, wrong = 0, unknown = 0, self_skipped = 0, unanswered = 0 } = counts
  const suspended = feedback.filter((item) => !item).length
  const paused = result.conflict?.active ? '原题选项与当前约定不匹配' : '待确认教材约定'
  const disputed = feedback.filter((item) => item?.disputed).length
  const heading = useRef<HTMLElement>(null)
  useEffect(() => {
    heading.current?.focus()
    void localDraft(space.id, null).catch(() => {})
  }, [space.id])
  return (
    <>
      <section className="panel question-index summary" aria-label="交卷摘要" tabIndex={-1} ref={heading}>
        <h2>交卷摘要</h2>
        <strong>
          共 {attempts.length} 题，有效选项 {right + wrong} 题
        </strong>
        <p aria-live="polite">
          答对 {right} · 答错 {wrong} · 不会 {unknown} · 跳过 {self_skipped} · 未答 {unanswered}
        </p>
        {suspended > 0 && (
          <p className="badge">
            {paused} · 暂停计分 {suspended} 题
          </p>
        )}
        {disputed > 0 && <p className="badge">异议待处理 {disputed} 题</p>}
        <h3>补弱队列</h3>
        {!queue.length && <p>本轮暂无待补项</p>}
        {queue.map((topic) => {
          const index = attempts.findIndex((a) => a.topic === topic)
          return (
            <a key={topic} href={'#' + attempts[index].question_id}>
              <span>
                第 {index + 1} 题 · {topic}
              </span>
              <strong>{states[mastery[topic]]}</strong>
            </a>
          )
        })}
        <h3>新题独立通过率</h3>
        {retest.total ? (
          <>
            <strong>
              独立通过 {retest.passed}/{retest.total}
            </strong>
            <p>
              未开始 {retest.not_started} · 辅助完成 {retest.assisted} · 缺题 {retest.missing} · 放弃{' '}
              {retest.abandoned} · 未通过 {retest.failed}
            </p>
          </>
        ) : (
          <p>不适用</p>
        )}
        <button disabled={pending} onClick={() => study({ restart_batch: attempts[0].batch_token })}>
          重新作答
        </button>
        <p>重做原题不会增加独立正确记录。</p>
      </section>
      <article className="panel" aria-label="学习区">
        <div className="flex items-center justify-between gap-2">
          <div className="eyebrow">自编样题 · 已交卷</div>
          <button onClick={() => study({ study_mode: 'learn_then_test' })} disabled={pending}>
            回到讲解
          </button>
        </div>
        <h1>逐题回顾</h1>
        {result.conflict && <Conventions conflict={result.conflict} pending={pending} study={study} />}
        {attempts.map((attempt, i) => {
          const question = space.questions[i]
          const grade = feedback[i]
          const previous = result.previous.filter(
            (p) => p.attempt.question_id === attempt.question_id && p.attempt.topic === attempt.topic,
          )
          return (
            <section className="review" key={attempt.question_id} id={attempt.question_id}>
              <h2>
                第 {i + 1} 题 · {attempt.topic}
                <span className="badge">{states[mastery[attempt.topic]]}</span>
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
              {grade && <p>{grade.explanation}</p>}
              {question.id === 'queue-length' && result.diagram && (
                <details>
                  <summary>看下标回绕图</summary>
                  <Queue key={result.conflict?.active} {...result.diagram} />
                </details>
              )}
              {grade && <Reading citation={grade.citation} />}
              {previous.length > 0 && (
                <details>
                  <summary>查看往期作答（{previous.length} 次）</summary>
                  {previous.map((p, index) => (
                    <section className="mt-3" role="group" aria-label="往期作答" key={p.attempt.batch_token}>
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
            </section>
          )
        })}
      </article>
    </>
  )
}
