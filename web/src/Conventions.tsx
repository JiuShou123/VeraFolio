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
    <section className="@container mb-6 wrap-anywhere" aria-label="教材约定冲突">
      <h2>循环队列里的 rear 指向哪里？</h2>
      <p aria-live="polite">
        <span className="badge">
          {conflict.active ? '已采用' + definitions[conflict.active] : '教材约定冲突 · 暂停计分'}
        </span>
      </p>
      <p className="text-sm">选择本空间的约定后，将重新核算循环队列的判空、判满和长度。</p>
      <div className="grid gap-3 @md:grid-cols-2">
        {(['tail', 'next_slot'] as const).map((key) => {
          const citation = conflict[key]
          return (
            <div key={key} className="mt-2 flex min-w-0 flex-col gap-2 rounded-xl bg-[#f6f8f5] p-4">
              <h3 className="text-sm font-semibold text-[#116353]">
                {citation.document} · 第 {citation.page} 页
              </h3>
              <blockquote className="grow whitespace-pre-wrap">{citation.passage}</blockquote>
              <details>
                <summary className="cursor-pointer py-2 text-sm">查看整页</summary>
                <p className="whitespace-pre-wrap">{citation.page_text}</p>
              </details>
              <button
                aria-pressed={key === conflict.active}
                className={key === conflict.active ? 'primary' : 'bg-white'}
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
