import { ChevronLeft, ChevronRight, Orbit, RotateCcw } from 'lucide-react'
import { useState } from 'react'

import type { QueueDiagram } from './api'

export function ReservedSlot({ tail }: { tail: boolean }) {
  const pointers = 'front = 0，rear = ' + (tail ? 6 : 7)
  return (
    <div role="img" aria-label={'队满留空示意，' + pointers + '。下标 0 至 6 已占用，下标 7 为保留空位。'}>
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
      <small>{pointers}。下标 0 至 6 已占用，下标 7 为保留空位。</small>
    </div>
  )
}

export function Queue({ path, rear, captions, notes }: QueueDiagram) {
  const [step, setStep] = useState(0)
  const index = path[step]
  return (
    <figure className="om-queue-card" aria-label="循环队列图解">
      <figcaption>
        <Orbit aria-hidden />
        循环队列图解
      </figcaption>
      <div className="pointers">
        <span>front = {path[0]}</span>
        <span>rear = {rear}</span>
      </div>
      <svg className="queue-diagram" viewBox="0 0 320 320" textAnchor="middle">
        <circle cx="160" cy="160" r="122" fill="none" stroke="var(--border)" strokeWidth="3" />
        <path d="M38 160 A122 122 0 0 1 160 38" fill="none" stroke="var(--accent)" strokeWidth="4" />
        <g role="list" aria-label="八个槽位">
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
                  {caption}
                </text>
              </g>
            )
          })}
        </g>
        <text x="160" y="136" fontSize="15" fill="var(--ink-muted)">
          有效下标
        </text>
        <text x="160" y="170" fontSize="23" fontWeight="700" fill="var(--ink-primary)">
          {path.join(' → ')}
        </text>
        <text x="160" y="197" fontSize="15" fill="var(--ink-muted)">
          队长 {path.length}
        </text>
      </svg>
      <p role="status">
        <strong>
          当前下标 {index} · 已计数 {step + 1} / {path.length}
        </strong>
        {notes[step]}
      </p>
      <div className="controls">
        <button disabled={step === 0} onClick={() => setStep(step - 1)}>
          <ChevronLeft aria-hidden />
          后退一步
        </button>
        <button className="primary" disabled={step === path.length - 1} onClick={() => setStep(step + 1)}>
          前进一步
          <ChevronRight aria-hidden />
        </button>
        <button onClick={() => setStep(0)}>
          <RotateCcw aria-hidden />
          重置
        </button>
      </div>
    </figure>
  )
}
