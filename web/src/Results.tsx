import { useEffect } from 'react'
import type { Action, BatchResult, Workbench } from './api'
import { localDraft } from './drafts'
import { Queue } from './Queue'
import { Reading } from './Reading'

const states: Record<string, string> = {
  unverified: '未验证',
  needs_remediation: '待补',
  needs_verification: '待独立验证',
  verified_once: '独立正确 1 次',
  provisionally_mastered: '暂时掌握',
}

function outcome(attempt: BatchResult['attempts'][number]) {
  if (attempt.confidence === 'unknown') return '不会'
  if (attempt.confidence === 'self_skipped') return '跳过'
  if (attempt.confidence === 'unanswered') return '未答'
  if (!attempt.correct) return '答错'
  return attempt.confidence === 'uncertain' ? '答对但不确定' : '答对'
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
  useEffect(() => {
    void localDraft(space.id, null).catch(() => {})
  }, [space.id])
  return (
    <>
      <section
        className="panel question-index summary"
        aria-label="交卷摘要"
        tabIndex={-1}
        ref={(el) => el?.focus()}
      >
        <h2>交卷摘要</h2>
        <strong>
          共 {attempts.length} 题，有效选项 {right + wrong} 题
        </strong>
        <p>
          答对 {right} · 答错 {wrong} · 不会 {unknown} · 跳过 {self_skipped} · 未答 {unanswered}
        </p>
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
        {attempts.map((attempt, i) => {
          const question = space.questions[i]
          const { answer, explanation } = feedback[i]
          const option = (key: string) => key + ' · ' + question.options['ABCD'.indexOf(key)]
          return (
            <section className="review" key={attempt.question_id} id={attempt.question_id}>
              <h2>
                第 {i + 1} 题 · {attempt.topic}
                <span className="badge">{states[mastery[attempt.topic]]}</span>
              </h2>
              <p>{question.prompt}</p>
              <div className="detail">
                <strong>{outcome(attempt)}</strong>
                {attempt.choice && <p>你的选择 {option(attempt.choice)}</p>}
                <p>标准答案 {option(answer)}</p>
              </div>
              <p>{explanation}</p>
              {question.id === 'queue-length' && (
                <details>
                  <summary>看下标回绕图</summary>
                  <Queue {...result.diagram} />
                </details>
              )}
              <Reading citation={feedback[i].citation} />
            </section>
          )
        })}
      </article>
    </>
  )
}
