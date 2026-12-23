import { useLanguage } from './language'
import { useMutation } from '@tanstack/react-query'
import { Timer } from 'lucide-react'
import { useEffect, useState } from 'react'
import { request, type Action, type SprintOverlay, type SprintRequest, type Workbench } from './api'

export function SprintClock({ space }: { space: Workbench }) {
  const { t } = useLanguage()
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const tick = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(tick)
  }, [])
  const plan = space.sprint
  if (!plan?.minutes || !space.sprint_started_at) return null
  const elapsed = Math.max(0, Math.floor((now - Date.parse(space.sprint_started_at)) / 60000))
  const left = plan.minutes - elapsed
  const available = left - plan.review_minutes
  const remaining = plan.covered.filter((item) => !space.sprint_done.includes(item.topic))
  const over = remaining.reduce((total, item) => total + item.minutes, 0) > available
  return (
    <div role="timer">
      <strong>{left > 0 ? t('剩余 ', 'Time left · ') + left + t(' 分钟', ' min') : t('时间到，可继续或退出冲刺', 'Time is up. Continue or exit the sprint.')}</strong>
      {left > 0 && over && !space.reading_only && remaining.length > 0 && (
        <p>
          {available > 0
            ? t('建议留 ', 'Save ') + available + t(' 分钟复测、', ' min for retesting and ') + plan.review_minutes + t(' 分钟复盘。', ' min for review. ')
            : t('建议现在复盘。', 'Review now. ')}
          {remaining.length > 1
            ? remaining
                .slice(1)
                .map((item) => item.topic)
                .join(t('、', ', ')) + t(' 留到下次。', ' can wait until next time.')
            : t('未完成的练习可留到下次。', 'Resume unfinished practice next time.')}
        </p>
      )}
    </div>
  )
}

export function Sprint({
  space,
  study,
  pending,
}: {
  space: Workbench
  study: (action: Action) => void
  pending: boolean
}) {
  const { t } = useLanguage()
  const preview = useMutation({
    networkMode: 'always',
    mutationFn: (options: SprintRequest) =>
      request<SprintOverlay>('/' + space.id + '/sprint', 'POST', options),
  })
  const plan = preview.data
  const excluded = Object.entries(space.coverage).flatMap(([name, chapters]) => {
    if (!chapters.length) return [name]
    const missing = chapters.filter((c) => !space.available_chapters?.includes(c))
    return missing.length ? [name + ' · ' + missing.join(t('、', ', ')) + t('待补资料', ' · Needs materials')] : []
  })
  return (
    <section className="sprint">
      <div className="sprint-actions">
        <button disabled={pending || preview.isPending} onClick={() => preview.mutate({ minutes: 10 })}>
          <Timer aria-hidden />
          {t('还剩 10 分钟', '10 minutes left')}
        </button>
        <button
          disabled={pending || preview.isPending}
          onClick={() => preview.mutate({ minutes: null, brief: true })}
        >
          {t('只看关键步骤', 'Key steps only')}
        </button>
      </div>
      {preview.error && <p role="alert">{preview.error.message}</p>}
      {plan && (
        <section className="sprint-plan" aria-label={t('冲刺预览', 'Sprint preview')}>
          {!plan.covered.length ? (
            <>
              <strong>{t('只回看一条要点 · 未复测', 'One key point · No retest')}</strong>
              <p>
                {space.cards[space.position]?.body ??
                  t('先回想「', 'Recall the steps for “') +
                    (plan.deferred[0]?.topic ?? space.chapter) +
                    t('」的解题步骤，待时间充足再独立复测。', '”. Retest independently when you have time.')}
              </p>
            </>
          ) : (
            <strong>
              {plan.brief ? t('只练一张卡', 'One card') : t('预计覆盖', 'Planned coverage')} · {space.subject}
            </strong>
          )}
          {!plan.brief && !plan.minutes && <p>{t('只按优先级排序，不预估每天用时。', 'Sorted by priority without daily time estimates.')}</p>}
          {plan.covered.map(({ topic, minutes, reason }) => (
            <div key={topic}>
              <strong>
                {topic} · {minutes} {t('分钟', 'min')}
              </strong>
              <p>{reason}</p>
            </div>
          ))}
          {plan.review_minutes > 0 && <strong>{t(`留 ${plan.review_minutes} 分钟复盘`, `Save ${plan.review_minutes} min for review`)}</strong>}
          <strong>{t('本轮未覆盖', 'Outside this round')}</strong>
          {plan.deferred.map(({ topic, reason }) => (
            <p key={topic}>
              {topic} · {reason}
            </p>
          ))}
          <p>{excluded.join(t('、', ', '))}</p>
          <details>
            <summary>{t('调整顺序和用时', 'Adjust order and time')}</summary>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                const fields = new FormData(e.currentTarget)
                const estimates = Object.fromEntries(
                  [...plan.covered, ...plan.deferred].map(({ topic }) => [topic, Number(fields.get(topic))]),
                )
                preview.mutate({
                  ...preview.variables!,
                  minutes: Number(fields.get('minutes')) || null,
                  focus: String(fields.get('focus')) || undefined,
                  important: fields.getAll('important').map(String),
                  estimates,
                })
              }}
            >
              {!plan.brief && (
                <>
                  <label className="flex items-center justify-between">
                    {t('剩余分钟', 'Minutes left')}
                    <input
                      type="number"
                      name="minutes"
                      min={1}
                      max={1440}
                      defaultValue={plan.minutes ?? ''}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => preview.mutate({ ...preview.variables!, minutes: null })}
                  >
                    {t('剩三天', 'Three days left')}
                  </button>
                </>
              )}
              <label>
                {t('指定考点', 'Focus topic')}
                <select name="focus" defaultValue={preview.variables?.focus}>
                  <option value="">{t('按掌握状态', 'By mastery')}</option>
                  {[...plan.covered, ...plan.deferred].map(({ topic }) => (
                    <option key={topic}>{topic}</option>
                  ))}
                </select>
              </label>
              <p>{t('勾选重要考点，修改预计分钟数。', 'Mark important topics and adjust estimated minutes.')}</p>
              {[...plan.covered, ...plan.deferred].map(({ topic, minutes }) => (
                <div key={topic} className="flex items-center justify-between gap-1">
                  <label className="inline-flex items-center gap-2">
                    <input
                      type="checkbox"
                      name="important"
                      value={topic}
                      defaultChecked={preview.variables?.important?.includes(topic)}
                    />
                    {topic}
                  </label>
                  <input
                    type="number"
                    name={topic}
                    required
                    min={1}
                    max={1440}
                    defaultValue={minutes}
                    aria-label={topic + t('用时', ' · Minutes')}
                  />
                </div>
              ))}
              <button>{t('更新预览', 'Update preview')}</button>
            </form>
          </details>
          <p>{t('原范围和未交卷草稿都会保留。', 'Your scope and unfinished draft will stay intact.')}</p>
          <button
            className="primary"
            disabled={pending || !plan.covered.length}
            onClick={() => study({ start_sprint: preview.variables!, confirmed_plan: plan })}
          >
            {t('开始冲刺', 'Start sprint')}
          </button>
          <button disabled={pending} onClick={() => preview.reset()}>
            {t('取消预览', 'Cancel preview')}
          </button>
        </section>
      )}
    </section>
  )
}
