import type { Action, ConventionConflict } from './api'

const definitions = { tail: '队尾元素', next_slot: '下一写入位' }

export function Conventions({
  conflict,
  pending,
  study,
}: {
  conflict: ConventionConflict
  pending: boolean
  study: (action: Action) => void
}) {
  return (
    <section className="@container om-conflict-card wrap-anywhere" aria-label="教材约定冲突">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2>资料中 rear 的定义不一致</h2>
        <p aria-live="polite" className="m-0">
          <span className={conflict.active ? 'om-badge om-badge-ok' : 'om-badge om-badge-err'}>
            {conflict.active ? '已采用' + definitions[conflict.active] : '相关题目暂停计分'}
          </span>
        </p>
      </div>
      <p className="text-sm text-[var(--ink-muted)]">选择约定后，只会重新判定当前空间中涉及该约定的题目。</p>
      <div className="grid gap-3 @md:grid-cols-2">
        {(['tail', 'next_slot'] as const).map((key) => {
          const citation = conflict[key]
          return (
            <div key={key} className="om-conflict-option">
              <h3>
                {citation.document} · 第 {citation.page} 页
              </h3>
              <blockquote className="grow whitespace-pre-wrap">{citation.passage}</blockquote>
              <details>
                <summary className="cursor-pointer py-1 text-sm text-[var(--accent)] font-medium">查看整页</summary>
                <p className="whitespace-pre-wrap text-sm">{citation.page_text}</p>
              </details>
              <button
                aria-pressed={key === conflict.active}
                className={key === conflict.active ? 'primary' : ''}
                disabled={pending}
                onClick={() => study({ active_convention: key })}
              >
                采用{definitions[key]}
              </button>
            </div>
          )
        })}
      </div>
    </section>
  )
}
