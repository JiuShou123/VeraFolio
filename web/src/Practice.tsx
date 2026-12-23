import { Brief } from './LearnerMemory'
import { Scratchpad } from './Ink'
import { useLanguage, type Translate } from './language'
import { useIsMutating, type UseMutateFunction } from '@tanstack/react-query'
import { useContext, useEffect, useRef, useState } from 'react'
import { AttemptGrade } from './AttemptGrade'
import { choiceKeys, type Action, type Attempt, type Workbench, type PracticeCard, type VariantOrigin } from './api'
import { Reading } from './Reading'
import { Privacy, saveMessage, type SaveStatus, SyncStatus } from './Privacy'
import { practiceSelection, server } from './storage'
import { Tutor, WidgetText } from './Tutor'

export function variantLabel(t: Translate, origin: VariantOrigin, status: Attempt['verification_status']) {
  if (origin.provenance === 'curated') return status === 'rule_verified' ? t('原文回忆 · 规则已核验', 'Source recall · Rule verified') : t('自编变式 · 已核验', 'Curated variant · Verified')
  if (origin.provenance === 'imported') return t('个人题库 · 已确认', 'My question bank · Confirmed')
  const source = origin.sample ? t('AI 生成样例', 'AI sample') : t('AI 生成变式', 'AI variant')
  return source + (status === 'rule_verified' ? t(' · 规则已核验', ' · Rule verified') : t(' · 待核验 · 仅供练习', ' · Unverified · Practice only'))
}

type PracticeProps = {
  space: Workbench
  study: UseMutateFunction<Workbench, Error, Action, boolean | undefined>
  pending: boolean
}

export function MissingVariant({ topic, space, pending, study }: PracticeProps & { topic: string }) {
  const { t } = useLanguage()
  const round = space.result?.attempts[0].batch_token
  return (
    <>
      <p>{t('待补题 · 暂无已核验的新变式题。', 'No new verified variants available.')}</p>
      {round && space.candidate_topics?.includes(topic) && (
        <button disabled={pending} onClick={() => study({ practice: topic, round_token: round })}>
          {t('AI 变式 ·', 'AI variant ·')} {topic}
        </button>
      )}
      {round && server && space.tutor_available && !space.quiz_pending && <Tutor space={space} topic={topic} />}
    </>
  )
}

export function Practice({ card, space, study, pending: updating }: PracticeProps & { card: PracticeCard }) {
  const { t } = useLanguage()
  const { batch_token: practice_token, topic, hints, attempt, feedback } = card
  const [selection, setSelection] = useState<{ sheet: string; local?: boolean }>()
  // A local pick renders before the parent receives the mutation notification.
  const saving = useIsMutating({ mutationKey: ['study', space.id] })
  const pending = updating || saving > 0
  const sheet = selection?.sheet ?? card.sheet
  const unsaved = !pending && (sheet !== card.sheet || selection?.local === false)
  const status: SaveStatus = pending ? 'saving' : unsaved
    ? { local: !!selection?.local }
    : sheet ? 'saved' : 'select'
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
    <section className="om-card practice" aria-label={t('变式练习', 'Variant practice')} ref={article} tabIndex={-1}>
      {!server && <Brief space={space} pending={pending} hint={()=>study({practice_token,hint:1})}/>}
      <div className="eyebrow">{variantLabel(t, card, card.verification_status)}</div>
      <h1>{topic}</h1>
      {attempt && feedback ? (
        <>
          <p>{card.prompt}</p>
          <AttemptGrade
            attempt={attempt}
            grade={feedback}
            options={card.options}
            paused={t('待核对约定', 'Check convention')}
            pending={pending}
            study={study}
          />
          {reference && <WidgetText text={feedback.explanation} space={space} />}
          {!reference && !feedback.disputed && (
            <div role="status">
              <strong>
                {card.provenance === 'imported'
                  ? t('录入时已知答案，本题不计入掌握证据。', 'You entered the answer key. This attempt cannot count toward mastery.')
                  : attempt.solution_viewed
                  ? t('已查看解析', 'Solution viewed')
                  : skipped
                    ? t('本轮跳过', 'Skipped this round')
                    : !feedback.correct
                      ? t('待补', 'Needs review')
                      : hints.length
                        ? t('借助提示完成', 'Solved with hints')
                        : attempt.confidence === 'uncertain'
                          ? t('答对（不确定）', 'Correct (unsure)')
                          : t('复测通过', 'Retest passed')}
              </strong>
              {state && !skipped && (
                <p>
                  {mastered
                    ? t('暂时掌握', 'Provisional mastery')
                    : state === 'verified_once'
                      ? t('新题独立通过 1 次', 'One new question passed independently')
                      : state === 'needs_verification'
                        ? t('待独立验证', 'Needs independent retest')
                        : t('请核对关键步骤', 'Check the key steps')}
                </p>
              )}
              <WidgetText text={feedback.explanation} space={space} />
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
                {t('练习新题', 'Try a new question')}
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
                {t('不确定', 'Unsure')}
              </button>
              <button aria-pressed={sheet === '?'} onClick={() => pick('?')}>
                {t('不会', 'Unsure how')}
              </button>
              <button aria-pressed={sheet === '跳'} onClick={() => pick('跳')}>
                {t('自评跳过', 'Skip')}
              </button>
            </div>
          </fieldset>
          <p role="status" className={unsaved ? 'unsaved' : ''}>
            {sheet && (sheet === '?' ? t('不会', 'Unsure how') : sheet === '跳' ? t('跳过', 'Skipped') : t('已选 ', 'Selected ') + sheet) + ' · '}
            {saveMessage(t, status)}
          </p>
          {sheet && <SyncStatus label={t('练习', 'Practice')} status={status} />}
          {unsaved && <button id="sync-action" onClick={() => pick(sheet)}>{t('重试保存', 'Retry save')}</button>}
          <div className="flex flex-wrap gap-2">
            {[1, 2].map((step) => (
              <button
                key={step}
                disabled={pending || hints.length !== step - 1}
                onClick={() => study({ practice_token, hint: step })}
              >
                {t('提示', 'Hint')} {step}
              </button>
            ))}
            <button disabled={pending} onClick={() => study({ practice_token, reveal: true })}>
              {t('查看答案', 'Show answer')}
            </button>
          </div>
          <p className="text-sm text-[var(--ink-muted)]">
            {reference
              ? t('本题不计分，不影响考点掌握状态。查看答案后本题结束。', 'This question is ungraded and does not affect mastery. Revealing the answer ends the attempt.')
              : t('查看答案后本题结束。借助提示或标记「不确定」后答对，仍须独立作答新题。', 'Revealing the answer ends the attempt. If you use a hint or mark an answer unsure, you still need to solve a new question independently.')}
          </p>
          {hints.map((hint, i) => (
            <p key={hint} className="detail">
              {t(`第 ${i + 1} 步`, `Step ${i + 1}`)} · {hint}
            </p>
          ))}
          <button
            className="primary"
            disabled={pending || !sheet}
            onClick={() => study({ practice_token, response: sheet })}
          >
            {t('提交本题', 'Submit answer')}
          </button>
        </>
      )}
      <div id="practice-scratchpad" tabIndex={-1}><Scratchpad question={card} /></div>
      {next && (
        <button disabled={pending} onClick={() => study({ practice: next, round_token: card.round_token })}>
          {remaining?.[0]?.topic === next ? t('继续', 'Continue') : t('切换考点', 'Switch topic')}
        </button>
      )}
      {(result || readingMaterials) && !space.sprint && (
        <button disabled={pending} onClick={() => study({ pause_practice: practice_token })}>
          {readingMaterials ? t('返回资料', 'Back to sources') : t('返回逐题回顾', 'Back to review')}
        </button>
      )}
    </section>
  )
}
