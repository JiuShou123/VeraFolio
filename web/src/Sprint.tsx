import { useMutation } from '@tanstack/react-query'
import { Timer } from 'lucide-react'
import { useEffect, useState } from 'react'
import { request, type Action, type SprintOverlay, type SprintRequest, type Workbench } from './api'

export function SprintClock({ space }: { space: Workbench }) {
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
      <strong>{left > 0 ? '剩余 ' + left + ' 分钟' : '时间到，可继续或退出冲刺'}</strong>
      {left > 0 && over && !space.reading_only && remaining.length > 0 && (
        <p>
          {available > 0
            ? '建议留 ' + available + ' 分钟复测、' + plan.review_minutes + ' 分钟复盘。'
            : '建议现在复盘。'}
          {remaining.length > 1
            ? remaining
                .slice(1)
                .map((item) => item.topic)
                .join('、') + ' 留到下次。'
            : '未完成的练习可留到下次。'}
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
  const preview = useMutation({
    networkMode: 'always',
    mutationFn: (options: SprintRequest) =>
      request<SprintOverlay>('/' + space.id + '/sprint', 'POST', options),
  })
  const plan = preview.data
  const excluded = Object.entries(space.coverage).flatMap(([name, chapters]) => {
    if (!chapters.length) return [name]
    const missing = chapters.filter((c) => !space.available_chapters?.includes(c))
    return missing.length ? [name + ' · ' + missing.join('、') + '待补资料'] : []
  })
  return (
    <section className="sprint">
      <div className="sprint-actions">
        <button disabled={pending || preview.isPending} onClick={() => preview.mutate({ minutes: 10 })}>
          <Timer aria-hidden />
          还剩 10 分钟
        </button>
        <button
          disabled={pending || preview.isPending}
          onClick={() => preview.mutate({ minutes: null, brief: true })}
        >
          只看关键步骤
        </button>
      </div>
      {preview.error && <p role="alert">{preview.error.message}</p>}
      {plan && (
        <section className="sprint-plan" aria-label="冲刺预览">
          {!plan.covered.length ? (
            <>
              <strong>只回看一条要点 · 未复测</strong>
              <p>
                {space.cards[space.position]?.body ??
                  '先回想「' +
                    (plan.deferred[0]?.topic ?? space.chapter) +
                    '」的解题步骤，待时间充足再独立复测。'}
              </p>
            </>
          ) : (
            <strong>
              {plan.brief ? '只练一张卡' : '预计覆盖'} · {space.subject}
            </strong>
          )}
          {!plan.brief && !plan.minutes && <p>只按优先级排序，不预估每天用时。</p>}
          {plan.covered.map(({ topic, minutes, reason }) => (
            <div key={topic}>
              <strong>
                {topic} · {minutes} 分钟
              </strong>
              <p>{reason}</p>
            </div>
          ))}
          {plan.review_minutes > 0 && <strong>留 {plan.review_minutes} 分钟复盘</strong>}
          <strong>本轮未覆盖</strong>
          {plan.deferred.map(({ topic, reason }) => (
            <p key={topic}>
              {topic} · {reason}
            </p>
          ))}
          <p>{excluded.join('、')}</p>
          <details>
            <summary>调整顺序和用时</summary>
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
                    剩余分钟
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
                    剩三天
                  </button>
                </>
              )}
              <label>
                指定考点
                <select name="focus" defaultValue={preview.variables?.focus}>
                  <option value="">按掌握状态</option>
                  {[...plan.covered, ...plan.deferred].map(({ topic }) => (
                    <option key={topic}>{topic}</option>
                  ))}
                </select>
              </label>
              <p>勾选重要考点，修改预计分钟数。</p>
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
                    aria-label={topic + '用时'}
                  />
                </div>
              ))}
              <button>更新预览</button>
            </form>
          </details>
          <p>原范围和未交卷草稿都会保留。</p>
          <button
            className="primary"
            disabled={pending || !plan.covered.length}
            onClick={() => study({ start_sprint: preview.variables!, confirmed_plan: plan })}
          >
            开始冲刺
          </button>
          <button disabled={pending} onClick={() => preview.reset()}>
            取消预览
          </button>
        </section>
      )}
    </section>
  )
}
