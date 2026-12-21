import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { Action, Workbench, PracticeCard } from './api'
import { Reading } from './Reading'

export function Practice({
  card,
  space,
  study,
  pending,
  children,
}: {
  card: PracticeCard
  space: Workbench
  study: (action: Action) => void
  pending: boolean
  children?: ReactNode
}) {
  const { batch_token: practice_token, topic, hints, attempt, feedback } = card
  const [sheet, setSheet] = useState(card.sheet)
  const article = useRef<HTMLElement>(null)
  useEffect(() => {
    article.current?.focus({ preventScroll: true })
    article.current?.scrollIntoView({ block: 'start' })
  }, [attempt?.batch_token])
  function pick(selection: string) {
    setSheet(selection)
    study({ practice_token, selection })
  }
  const { result } = space
  const state = result?.summary.mastery[topic]
  const mastered = state === 'provisionally_mastered'
  const available = space.recommendations.map((item) => item.topic)
  const remaining = space.sprint?.covered.filter((item) => !space.sprint_done.includes(item.topic))
  const next = remaining
    ? remaining.find((item) => item.topic !== topic)?.topic
    : available.find(
        (candidate) => candidate !== topic && (!result || result.summary.queue.includes(candidate)),
      )
  const skipped = attempt?.confidence === 'self_skipped'
  const uncertain = sheet.length === 2 && sheet.endsWith('?')
  return (
    <section className="panel practice" aria-label="变式练习" ref={article} tabIndex={-1}>
      <div className="eyebrow">自编变式 · 已核验</div>
      <h1>{topic}</h1>
      {attempt && feedback ? (
        <>
          <p>{card.prompt}</p>
          {children ?? (
            <div className="detail">
              {attempt.choice && (
                <p>
                  你的选择 {attempt.choice} · {card.options['ABCD'.indexOf(attempt.choice)]}
                </p>
              )}
              <p>
                标准答案 {feedback.answer} · {card.options['ABCD'.indexOf(feedback.answer)]}
              </p>
            </div>
          )}
          {!feedback.disputed && (
            <div role="status">
              <strong>
                {attempt.solution_viewed
                  ? '已看解析'
                  : skipped
                    ? '本轮跳过'
                    : !feedback.correct
                      ? '待补'
                      : hints.length
                        ? '借助提示完成'
                        : attempt.confidence === 'uncertain'
                          ? '答对但不确定'
                          : '复测通过'}
              </strong>
              {state && !skipped && (
                <p>
                  {mastered
                    ? '暂时掌握'
                    : state === 'verified_once'
                      ? '新题通过 1 次'
                      : state === 'needs_verification'
                        ? '待独立验证'
                        : '先核对关键一步'}
                </p>
              )}
              <p>{feedback.explanation}</p>
            </div>
          )}
          <Reading citation={feedback.citation} />
          {!space.sprint &&
            !mastered &&
            !skipped &&
            (!available.includes(topic) ? (
              <p>待补题 · 暂无未见过的已核验变式。</p>
            ) : (
              <button
                className="primary"
                disabled={pending}
                onClick={() => study({ practice: topic, round_token: card.round_token })}
              >
                再做一道新题
              </button>
            ))}
        </>
      ) : (
        <>
          <fieldset className="question" disabled={pending}>
            <legend>{card.prompt}</legend>
            {card.options.map((option, i) => {
              const key = 'ABCD'[i]
              return (
                <label key={option}>
                  <input
                    type="radio"
                    name={card.id}
                    checked={sheet.startsWith(key)}
                    onChange={() => pick(key)}
                  />
                  {key} · {option}
                </label>
              )
            })}
            <div className="answer-flags">
              <button
                disabled={!/^[ABCD]/.test(sheet)}
                aria-pressed={uncertain}
                onClick={() => pick(uncertain ? sheet[0] : sheet + '?')}
              >
                不确定
              </button>
              <button aria-pressed={sheet === '?'} onClick={() => pick('?')}>
                不会
              </button>
              <button aria-pressed={sheet === '跳'} onClick={() => pick('跳')}>
                我会，跳过
              </button>
            </div>
          </fieldset>
          <p role="status">
            {pending ? '正在保存…' : sheet !== card.sheet ? '尚未保存' : sheet ? '已保存' : '请选择一个选项'}
          </p>
          <div className="flex flex-wrap gap-2">
            {[1, 2].map((step) => (
              <button
                key={step}
                disabled={pending || hints.length !== step - 1}
                onClick={() => study({ practice_token, hint: step })}
              >
                提示 {step}
              </button>
            ))}
            <button disabled={pending} onClick={() => study({ practice_token, reveal: true })}>
              看答案
            </button>
          </div>
          <p className="text-sm text-[var(--muted)]">
            看答案会结束这题。看提示或不确定时答对，需要换新题独立验证。
          </p>
          {hints.map((hint, i) => (
            <p key={hint} className="detail">
              第 {i + 1} 步 · {hint}
            </p>
          ))}
          <button
            className="primary"
            disabled={pending || !sheet}
            onClick={() => study({ practice_token, response: sheet })}
          >
            提交这题
          </button>
        </>
      )}
      {next && (
        <button disabled={pending} onClick={() => study({ practice: next, round_token: card.round_token })}>
          {remaining?.[0]?.topic === next ? '继续' : '换一个'}
        </button>
      )}
      {result && !space.sprint && (
        <button disabled={pending} onClick={() => study({ pause_practice: practice_token })}>
          回到逐题回顾
        </button>
      )}
    </section>
  )
}
