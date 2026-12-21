import { ChevronLeft, ChevronRight, Orbit, RotateCcw } from 'lucide-react'
import { useState } from 'react'

const path = [6, 7, 0]
const captions = ['队内', '待写', '空闲', '空闲', '空闲', '保留', '队头', '队内']
const notes = ['队头是第一个有效位置。', '再走一格，绕回下标 0。', '下一格是 rear，在这里停止。']

export function Queue() {
  const [step, setStep] = useState(0)
  const index = path[step]
  return (
    <figure className="panel queue" aria-label="循环队列图解">
      <figcaption>
        <Orbit aria-hidden />
        循环队列图解
      </figcaption>
      <div className="pointers">
        <span>front = 6</span>
        <span>rear = 1</span>
      </div>
      <svg className="queue-diagram" viewBox="0 0 320 320" textAnchor="middle">
        <circle cx="160" cy="160" r="122" fill="none" stroke="#dde8e2" strokeWidth="3" />
        <path d="M38 160 A122 122 0 0 1 160 38" fill="none" stroke="#31967f" strokeWidth="4" />
        <g role="list" aria-label="八个槽位">
          {captions.map((caption, i) => {
            const angle = (Math.PI * i) / 4
            return (
              <g
                key={i}
                role="listitem"
                transform={`translate(${160 + 122 * Math.sin(angle)},${160 - 122 * Math.cos(angle)})`}
                className={i === index ? 'current' : path.includes(i) ? 'filled' : i === 1 ? 'rear' : 'empty'}
              >
                <rect x="-29" y="-29" width="58" height="58" rx="16" />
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
        <text x="160" y="136" fontSize="15" fill="#526b61">
          有效下标
        </text>
        <text x="160" y="170" fontSize="23" fontWeight="700" fill="#174f43">
          {path.join(' → ')}
        </text>
        <text x="160" y="197" fontSize="15" fill="#526b61">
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
