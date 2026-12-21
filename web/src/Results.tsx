import { useEffect, useRef } from 'react'
import type { Action, BatchResult, Workbench } from './api'
import { localDraft } from './drafts'
import { Queue } from './Queue'
import { Reading } from './Reading'
import { Practice } from './Practice'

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
  const card = space.practice
  const summaryRef = useRef<HTMLElement>(null)
  const { counts, queue, mastery, retest } = summary
  const { right = 0, wrong = 0, unknown = 0, self_skipped = 0, unanswered = 0 } = counts
  useEffect(() => {
    void localDraft(space.id, null).catch(() => {})
    if (!card) summaryRef.current?.focus()
  }, [space.id])
  return (
    <>
      <section
        className="panel question-index summary"
        aria-label="交卷摘要"
        tabIndex={-1}
        ref={summaryRef}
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
          if (card) return (
            <button key={topic} disabled={pending || result.missing_topics.includes(topic)}
              onClick={() => study({ practice: topic, round_token: card.round_token })}>
              {topic} · {result.missing_topics.includes(topic) ? '待补题' : states[mastery[topic]]}
            </button>
          )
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
            <p>首道新题 · 复测题供给 {retest.total - retest.missing}/{retest.total}</p>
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
      {card ? (
        <Practice key={card.batch_token} card={card} space={space} study={study} pending={pending} />
      ) : (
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
          const { topic } = attempt
          const records = result.retests.filter((r) => r.attempt.topic === topic)
          const evidence = summary.evidence[topic] ?? []
          const mastered = mastery[topic] === 'provisionally_mastered'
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
              {records.length > 0 && (
                <details>
                  <summary>{mastered ? '展开两次独立正确记录' : '查看复测记录'}</summary>
                  <section aria-label={mastered ? '掌握证据' : '复测记录'}>
                    {records.map(({ attempt: a, prompt, options }) => {
                      const independent = evidence.some((e) => e.batch_token === a.batch_token)
                      if (mastered && !independent) return null
                      return (
                        <div className="detail" key={a.batch_token}>
                          <p>{prompt}</p>
                          <strong>{a.solution_viewed ? '已看解析' : independent ? '首次独立答对' : outcome(a)}</strong>
                          {a.choice && <p>你的选择 {a.choice} · {options['ABCD'.indexOf(a.choice)]} · 提示 {a.hints_used} 次</p>}
                        </div>
                      )
                    })}
                  </section>
                </details>
              )}
              {(queue.includes(topic) || (records.length > 0 && mastery[topic] === 'verified_once')) &&
                (result.missing_topics.includes(topic) ? <p>待补题 · 暂无未见过的已核验变式。</p> : (
                  <button className="primary" disabled={pending}
                    onClick={() => study({ practice: topic, round_token: attempt.batch_token })}>
                    补弱 · {topic}
                  </button>
                ))}
            </section>
          )
        })}
      </article>
      )}
    </>
  )
}
