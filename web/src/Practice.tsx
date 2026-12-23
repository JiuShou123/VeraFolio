import { useIsMutating, type UseMutateFunction } from '@tanstack/react-query'
import { useContext, useEffect, useRef, useState } from 'react'
import { AttemptGrade } from './AttemptGrade'
import { choiceKeys, type Action, type Attempt, type Workbench, type PracticeCard, type VariantOrigin } from './api'
import { Reading } from './Reading'
import { pendingSync, Privacy, storageError, SyncStatus } from './Privacy'
import { practiceSelection, server } from './storage'
import { Tutor } from './Tutor'

export function variantLabel(origin: VariantOrigin, status: Attempt['verification_status']) {
  if (origin.provenance === 'curated') return status === 'rule_verified' ? '原文回忆 · 规则已核验' : '自编变式 · 已核验'
  if (origin.provenance === 'imported') return '个人题库 · 已确认'
  const source = origin.sample ? 'AI 生成样例' : 'AI 生成变式'
  return source + (status === 'rule_verified' ? ' · 规则已核验' : ' · 待核验 · 仅供练习')
}

type PracticeProps = {
  space: Workbench
  study: UseMutateFunction<Workbench, Error, Action, boolean | undefined>
  pending: boolean
}

export function MissingVariant({ topic, space, pending, study }: PracticeProps & { topic: string }) {
  const round = space.result?.attempts[0].batch_token
  return (
    <>
      <p>待补题 · 暂无已核验的新变式题。</p>
      {round && space.candidate_topics?.includes(topic) && (
        <button disabled={pending} onClick={() => study({ practice: topic, round_token: round })}>
          AI 变式 · {topic}
        </button>
      )}
      {round && space.tutor_available && !space.quiz_pending && <Tutor space={space} topic={topic} />}
    </>
  )
}

export function Practice({ card, space, study, pending: updating }: PracticeProps & { card: PracticeCard }) {
  const { batch_token: practice_token, topic, hints, attempt, feedback } = card
  const [selection, setSelection] = useState<{ sheet: string; local?: boolean }>()
  // A local pick renders before the parent receives the mutation notification.
  const saving = useIsMutating({ mutationKey: ['study', space.id] })
  const pending = updating || saving > 0
  const sheet = selection?.sheet ?? card.sheet
  const unsaved = !pending && (sheet !== card.sheet || selection?.local === false)
  const status = pending ? '正在保存…' : unsaved
    ? selection?.local ? pendingSync : storageError
    : sheet ? '已保存' : '请选择答案'
  useEffect(() => {
    if (attempt) return
    practiceSelection(space.id, practice_token)
      .then((local) => {
        if (local) setSelection((current) => current ?? local)
      })
      .catch(() => {})
  }, [space.id, practice_token, attempt])
  const article = useRef<HTMLElement>(null)
  useEffect(() => {
    article.current?.focus({ preventScroll: true })
    article.current?.scrollIntoView({ block: 'start' })
  }, [attempt?.batch_token])
  if (useContext(Privacy)?.staleSources) return null
  function pick(selection: string) {
    setSelection({ sheet: selection })
    study({ practice_token, selection }, {
      onError: (_, __, stored) => setSelection({ sheet: selection, local: !!stored && !!server }),
    })
  }
  const { result } = space
  const state = (result?.summary ?? space.personal_summary)?.mastery[topic]
  const readingMaterials = space.material_space && (space.reading_only || space.cards.length > 0)
  const mastered = state === 'provisionally_mastered'
  const reference = card.verification_status === 'unverified'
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
    <section className="om-card practice" aria-label="变式练习" ref={article} tabIndex={-1}>
      <div className="eyebrow">{variantLabel(card, card.verification_status)}</div>
      <h1>{topic}</h1>
      {attempt && feedback ? (
        <>
          <p>{card.prompt}</p>
          <AttemptGrade
            attempt={attempt}
            grade={feedback}
            options={card.options}
            paused="待核对约定"
            pending={pending}
            study={study}
          />
          {reference && <p>{feedback.explanation}</p>}
          {!reference && !feedback.disputed && (
            <div role="status">
              <strong>
                {card.provenance === 'imported'
                  ? '录入时已知答案，本题不计入掌握证据。'
                  : attempt.solution_viewed
                  ? '已查看解析'
                  : skipped
                    ? '本轮跳过'
                    : !feedback.correct
                      ? '待补'
                      : hints.length
                        ? '借助提示完成'
                        : attempt.confidence === 'uncertain'
                          ? '答对（不确定）'
                          : '复测通过'}
              </strong>
              {state && !skipped && (
                <p>
                  {mastered
                    ? '暂时掌握'
                    : state === 'verified_once'
                      ? '新题独立通过 1 次'
                      : state === 'needs_verification'
                        ? '待独立验证'
                        : '请核对关键步骤'}
                </p>
              )}
              <p>{feedback.explanation}</p>
            </div>
          )}
          {feedback.citation && <Reading citation={feedback.citation} />}
          {!space.sprint &&
            !readingMaterials &&
            !mastered &&
            !skipped &&
            !result?.summary.skipped.includes(topic) &&
            (!available.includes(topic) ? (
              <MissingVariant topic={topic} space={space} pending={pending} study={study} />
            ) : (
              <button
                className="primary"
                disabled={pending}
                onClick={() => study({ practice: topic, round_token: card.round_token })}
              >
                练习新题
              </button>
            ))}
        </>
      ) : (
        <>
          <fieldset className="question" disabled={pending}>
            <legend>{card.prompt}</legend>
            {card.options.map((option, i) => {
              const key = choiceKeys(card.options)[i]
              return (
                <label key={option}>
                  <input
                    type="radio"
                    name={card.id}
                    checked={sheet.startsWith(key)}
                    onChange={() => pick(key)}
                  />
                  {key === option ? key : key + ' · ' + option}
                </label>
              )
            })}
            <div className="answer-flags">
              <button
                disabled={!sheet || !choiceKeys(card.options).includes(sheet[0])}
                aria-pressed={uncertain}
                onClick={() => pick(uncertain ? sheet[0] : sheet + '?')}
              >
                不确定
              </button>
              <button aria-pressed={sheet === '?'} onClick={() => pick('?')}>
                不会
              </button>
              <button aria-pressed={sheet === '跳'} onClick={() => pick('跳')}>
                自评跳过
              </button>
            </div>
          </fieldset>
          <p role="status" className={unsaved ? 'unsaved' : ''}>
            {sheet && (sheet === '?' ? '不会' : sheet === '跳' ? '跳过' : '已选 ' + sheet) + ' · '}
            {status}
          </p>
          {sheet && <SyncStatus label="练习" status={status} local={selection?.local} />}
          {unsaved && <button id="sync-action" onClick={() => pick(sheet)}>重试保存</button>}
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
              查看答案
            </button>
          </div>
          <p className="text-sm text-[var(--ink-muted)]">
            {reference
              ? '本题不计分，不影响考点掌握状态。查看答案后本题结束。'
              : '查看答案后本题结束。借助提示或标记「不确定」后答对，仍须独立作答新题。'}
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
            提交本题
          </button>
        </>
      )}
      {next && (
        <button disabled={pending} onClick={() => study({ practice: next, round_token: card.round_token })}>
          {remaining?.[0]?.topic === next ? '继续' : '切换考点'}
        </button>
      )}
      {(result || readingMaterials) && !space.sprint && (
        <button disabled={pending} onClick={() => study({ pause_practice: practice_token })}>
          {readingMaterials ? '返回资料' : '返回逐题回顾'}
        </button>
      )}
    </section>
  )
}
