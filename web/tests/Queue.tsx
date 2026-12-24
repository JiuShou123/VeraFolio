import { useLanguage } from '../src/language'
import { ChevronLeft, ChevronRight, Orbit, RotateCcw } from 'lucide-react'
import { useState } from 'react'

import type { QueueDiagram } from '../src/api'

export function ReservedSlot({ tail }: { tail: boolean }) {
  const { t } = useLanguage()
  const pointers = 'front = 0，rear = ' + (tail ? 6 : 7)
  return (
    <div role="img" aria-label={t('队满留空示意，', 'Full queue with one reserved slot, ') + pointers + t('。下标 0 至 6 已占用，下标 7 为保留空位。', '. Slots 0 to 6 are occupied. Slot 7 is reserved.')}>
      <div className="grid grid-cols-8 gap-1 text-center text-sm mb-2">
        {Array.from({ length: 8 }, (_, i) => (
          <span
            key={i}
            className={
              i === 7
                ? 'rounded-md border border-dashed border-[var(--status-warn-border)] bg-[var(--status-warn-bg)] text-[var(--status-warn-fg)] py-2 font-mono font-semibold'
                : 'rounded-md border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)] py-2 font-mono font-semibold'
            }
          >
            {i}
          </span>
        ))}
      </div>
      <small>{pointers}{t('。下标 0 至 6 已占用，下标 7 为保留空位。', '. Slots 0 to 6 are occupied. Slot 7 is reserved.')}</small>
    </div>
  )
}

export function Queue({ path, rear, captions, notes }: QueueDiagram) {
  const { t } = useLanguage()
  const [step, setStep] = useState(0)
  const index = path[step]
  const tail = path.includes(rear)
  const labels = ['Used', tail ? 'Tail' : 'Write', 'Free', 'Free', 'Free', 'Spare', 'Head', 'Used']
  const steps = [
    'Start counting at the head.',
    'The last index wraps to zero.',
    tail ? 'One item remains at the tail after index zero.' : 'Stop just before rear, the next write position.',
    'Count the item at rear, then stop.',
  ]
  return (
    <figure className="om-queue-card" aria-label={t('循环队列图解', 'Circular queue')}>
      <figcaption>
        <Orbit aria-hidden />
        {t('循环队列图解', 'Circular queue')}
      </figcaption>
      <div className="pointers">
        <span>front = {path[0]}</span>
        <span>rear = {rear}</span>
      </div>
      <svg className="queue-diagram" viewBox="0 0 320 320" textAnchor="middle">
        <circle cx="160" cy="160" r="122" fill="none" stroke="var(--border)" strokeWidth="3" />
        <path d="M38 160 A122 122 0 0 1 160 38" fill="none" stroke="var(--accent)" strokeWidth="4" />
        <g role="list" aria-label={t('八个槽位', 'Eight slots')}>
          {captions.map((caption, i) => {
            const angle = (Math.PI * i) / 4
            return (
              <g
                key={i}
                role="listitem"
                transform={`translate(${160 + 122 * Math.sin(angle)},${160 - 122 * Math.cos(angle)})`}
                className={
                  i === index ? 'current' : path.includes(i) ? 'filled' : i === rear ? 'rear' : 'empty'
                }
              >
                <rect x="-29" y="-29" width="58" height="58" rx="10" />
                <text y="-1" fontSize="22" fontWeight="700">
                  {i}
                </text>
                <text y="18" fontSize="14">
                  {t(caption, labels[i])}
                </text>
              </g>
            )
          })}
        </g>
        <text x="160" y="136" fontSize="15" fill="var(--ink-muted)">
          {t('有效下标', 'Active indices')}
        </text>
        <text x="160" y="170" fontSize="23" fontWeight="700" fill="var(--ink-primary)">
          {path.join(' → ')}
        </text>
        <text x="160" y="197" fontSize="15" fill="var(--ink-muted)">
          {t('队长', 'Length')} {path.length}
        </text>
      </svg>
      <p role="status">
        <strong>
          {t('当前下标', 'Index')} {index} {t('· 已计数', '· Counted')} {step + 1} / {path.length}
        </strong>
        {t(notes[step], steps[step])}
      </p>
      <div className="controls">
        <button disabled={step === 0} onClick={() => setStep(step - 1)}>
          <ChevronLeft aria-hidden />
          {t('后退一步', 'Back')}
        </button>
        <button className="om-queue-next" disabled={step === path.length - 1} onClick={() => setStep(step + 1)}>
          {t('前进一步', 'Next')}
          <ChevronRight aria-hidden />
        </button>
        <button onClick={() => setStep(0)}>
          <RotateCcw aria-hidden />
          {t('重置', 'Reset')}
        </button>
      </div>
    </figure>
  )
}

export function Panel({ diagram, active, visible }: {diagram: QueueDiagram; active?: string | null; visible: boolean}) {
  const { t } = useLanguage()
  return (
    <details>
                <summary className="text-sm font-semibold">{t('循环队列示例', 'Circular queue example')}</summary>
                {visible && <Queue key={active} {...diagram} />}
              </details>
  )
}

export function Review({ grade, result }: {grade: import('../src/api').BatchResult['feedback'][number]; result: import('../src/api').BatchResult}) {
  const { t } = useLanguage()
  return <>
            {grade?.diagram_type === 'reserved_slot' && (
              <ReservedSlot tail={result.conflict?.active === 'tail'} />
            )}
            {grade?.diagram_type === 'circular_queue' && result.diagram && (
              <>
                <details>
                  <summary>{t('查看下标回绕图', 'Show index wraparound')}</summary>
                  <Queue key={result.conflict?.active} {...result.diagram} />
                </details>
                <details>
                  <summary>{t('取模前加 N 的作用', 'Why add N before taking the remainder?')}</summary>
                  <p>
                    {t('跨越下标 0 时，rear 与 front 的差可能为负。取模前加 N 可使差值非负，且不改变对 N 取模的结果。', 'When the index wraps past 0, rear minus front can be negative. Adding N makes it nonnegative without changing the result modulo N.')}
                  </p>
                </details>
              </>
            )}
  </>
}
