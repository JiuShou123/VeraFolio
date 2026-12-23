import { useLanguage } from './language'
import { locator } from './Reading'
import type { Action, ConventionConflict } from './api'

export function Conventions({
  conflict,
  pending,
  study,
}: {
  conflict: ConventionConflict
  pending: boolean
  study: (action: Action) => void
}) {
  const { t } = useLanguage()
  const definitions = { tail: t('队尾元素', 'last element'), next_slot: t('下一写入位', 'next write position') }
  return (
    <section className="@container om-conflict-card wrap-anywhere" aria-label={t('教材约定冲突', 'Textbook conventions conflict')}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2>{t('各资料对 rear 的定义不一致', 'Sources disagree on the meaning of rear')}</h2>
        <p aria-live="polite" className="m-0">
          <span className={conflict.active ? 'om-badge om-badge-ok' : 'om-badge om-badge-err'}>
            {conflict.active ? t('已采用', 'Using ') + definitions[conflict.active] : t('相关题目暂停计分', 'Scoring paused for affected questions')}
          </span>
        </p>
      </div>
      <p className="text-sm text-[var(--ink-muted)]">{t('确认生效约定后，仅对当前学习空间内的相关题目重新判分。', 'Choosing a convention regrades only the affected questions in this space.')}</p>
      <div className="grid gap-3 @md:grid-cols-2">
        {(['tail', 'next_slot'] as const).map((key) => {
          const citation = conflict[key]
          return (
            <div key={key} className="om-conflict-option">
              <h3>
                {citation.document} · {locator(t, citation)}
              </h3>
              <blockquote className="grow whitespace-pre-wrap">{citation.passage}</blockquote>
              <details>
                <summary className="cursor-pointer py-1 text-sm text-[var(--accent)] font-medium">{t('查看整页', 'View full page')}</summary>
                <p className="whitespace-pre-wrap text-sm">{citation.page_text}</p>
              </details>
              <button
                aria-pressed={key === conflict.active}
                className={key === conflict.active ? 'primary' : ''}
                disabled={pending}
                onClick={() => study({ active_convention: key })}
              >
                {t('采用', 'Use')}{definitions[key]}
              </button>
            </div>
          )
        })}
      </div>
    </section>
  )
}
