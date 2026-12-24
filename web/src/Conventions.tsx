import { Check } from 'lucide-react'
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
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h2>{t('各资料对 rear 的定义不一致', 'Sources disagree on the meaning of rear')}</h2>
        <span aria-live="polite" className={conflict.active ? 'vf-result-note' : 'vf-result-warning'}>
          {conflict.active ? t('已采用', 'Using ') + definitions[conflict.active] : t('相关题目暂停计分', 'Scoring paused for affected questions')}
        </span>
      </header>
      <p className="vf-result-note">{t('选择约定后，只重判当前空间中的相关题目。', 'Choosing a convention regrades only the affected questions in this space.')}</p>
      <div className="grid gap-5 @md:grid-cols-2">
        {(['tail', 'next_slot'] as const).map((key) => {
          const citation = conflict[key]
          return (
            <div key={key} className="om-conflict-option">
              <h3>
                {citation.document} · {locator(t, citation)}
              </h3>
              <blockquote className="grow whitespace-pre-wrap">{citation.passage}</blockquote>
              <details>
                <summary>{t('查看整页', 'View full page')}</summary>
                <p className="whitespace-pre-wrap">{citation.page_text}</p>
              </details>
              <button
                aria-pressed={key === conflict.active}
                disabled={pending}
                onClick={() => study({ active_convention: key })}
              >
                {key === conflict.active && <Check aria-hidden />}
                {t('采用', 'Use ') + definitions[key]}
              </button>
            </div>
          )
        })}
      </div>
    </section>
  )
}
