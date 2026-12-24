import { useLayoutEffect, useRef, useState } from 'react'
import { ChevronDown, ChevronFirst, ChevronLast, ChevronLeft, ChevronRight, Play, SquareCode } from 'lucide-react'
import { useMutation } from '@tanstack/react-query'
import { request } from './api'
import { server } from './storage'
import { TraceHeap } from './TraceHeap'
import { offlineTrace, type Frame } from './offlineTrace'
import { useLanguage } from './language'
import './trace.css'

function Playback({ source, frames }: { source: string, frames: Frame[] }) {
  const { t } = useLanguage()
  const controls = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    controls.current!.focus({ preventScroll: true })
    controls.current!.scrollIntoView({ block: 'start' })
  }, [])
  const [at, setStep] = useState(0)
  const [predict, enable] = useState(false)
  const [pointer, choose] = useState('')
  const [target, setTarget] = useState('')
  const [answer, check] = useState<{ correct: boolean, actual: string }>()
  const frame = frames[at]
  const end = frames.length - 1
  const next = frames[at + 1]
  const changes = new Set(Object.keys(frame.pointer_edges).filter(name =>
    frames[at - 1]?.pointer_edges[name] !== frame.pointer_edges[name]))
  const pointers = next ? Object.keys(next.pointer_edges) : []
  const candidates = new Set([...Object.keys(frame.heap_nodes), ...(next ? Object.keys(next.heap_nodes) : []), 'null'])
  function go(step: number) {
    if (at === step) return
    if (step === end || !step) controls.current!.focus({ preventScroll: true })
    if (predict && pointer && target && step === at + 1) {
      const actual = next.pointer_edges[pointer] ?? 'null'
      check({ correct: actual === target, actual: pointer + ' → ' + actual })
    } else check(undefined)
    const upcoming = frames[step + 1]
    if (!upcoming || !Object.hasOwn(upcoming.pointer_edges, pointer)) choose('')
    setTarget('')
    setStep(step)
  }
  return <section className="om-snapshot" aria-label={t('执行快照', 'Execution snapshot')}>
    <nav ref={controls} tabIndex={-1} aria-label={t('单步执行', 'Playback')} onKeyDown={e => {
      const step = new Map([['ArrowLeft', at - 1], ['ArrowRight', at + 1], ['Home', 0], ['End', end]]).get(e.key)
      if (step === undefined) return
      e.preventDefault()
      go(Math.max(0, Math.min(step, end)))
    }}>
      <button aria-label={t('回到第一步', 'Reset')} disabled={!at} onClick={() => go(0)}><ChevronFirst aria-hidden /></button>
      <button aria-label={t('上一步', 'Previous step')} disabled={!at} onClick={() => go(at - 1)}><ChevronLeft aria-hidden /></button>
      <span aria-live="polite">{t('步骤', 'Step')} {frame.step}/{frames.length}</span>
      <button aria-label={t('下一步', 'Next step')} disabled={at === end} onClick={() => go(at + 1)}><ChevronRight aria-hidden /></button>
      <button aria-label={t('最后一步', 'Last step')} disabled={at === end} onClick={() => go(end)}><ChevronLast aria-hidden /></button>
    </nav>
    <code aria-current="step"><span>{frame.line}</span>{source.split('\n')[frame.line - 1]}</code>
    {answer && <p role="status" className={'om-badge om-badge-' + (answer.correct ? 'ok' : 'err')}>
      {answer.correct ? t('预测正确', 'Correct') : t('预测不符', 'Mismatch')} · {answer.actual}
    </p>}
    {Object.entries(frame.array_slots).map(([name, slots]) => <div key={name} className="om-trace-array">
      <code>{name}</code><div data-stack={name === 'stack'}>{slots.map((value, i) =>
        <span key={i} data-change={frames[at - 1]?.array_slots[name]?.[i] !== value}>
          <small>{i}</small>{value}{name === 'stack' && frame.stack_vars.top === String(i) && ' ← top'}
        </span>)}</div>
    </div>)}
    <div className="om-trace-values">{Object.entries(frame.stack_vars).map(([name, value]) =>
      <code key={name}>{name} = {value}</code>)}</div>
    {Object.keys(frame.heap_nodes).length > 0 && <>
      {pointers.length > 0 && <label className="om-forecast">
        <input type="checkbox" checked={predict} onChange={e => {
          enable(e.target.checked); choose(''); setTarget(''); check(undefined)
        }} />{t('预测下一步指针', 'Predict next pointer')}
      </label>}
      {predict && pointers.length > 0 && <fieldset className="om-prediction">
        <legend className="om-muted-note">{t('选择指针，再画出或选择目标。', 'Pick a pointer, then draw or select its target.')}</legend>
        <label>{t('预测指针', 'Pointer')}
          <select aria-label={t('预测指针', 'Pointer')} value={pointer} onChange={e => choose(e.target.value)}>
            <option value="">{t('选择指针', 'Choose pointer')}</option>
            {pointers.map(key => <option key={key}>{key}</option>)}
          </select>
        </label>
        <label>{t('预测目标', 'Target')}
          <select value={target} onChange={e => setTarget(e.target.value)}>
            <option value="">{t('选择目标', 'Choose target')}</option>
            {[...candidates].map(id => <option key={id}>{id}</option>)}
          </select>
        </label>
      </fieldset>}
      <TraceHeap key={at} frame={frame} changes={changes} target={target}
        onTarget={predict && pointers.length ? setTarget : undefined} />
    </>}
    <div className="om-trace-values">{Object.entries(frame.pointer_edges).map(([name, value]) =>
      <code key={name} data-change={changes.has(name)}>{name} → {value ?? 'null'}</code>)}</div>
  </section>
}

export function ExecutionTraceDiagram({ space }: { space: string }) {
  const { t } = useLanguage()
  const [started, setStarted] = useState(false)
  return <details className="om-trace" onToggle={event => {
    if (event.currentTarget.open) setStarted(true)
  }}>
    <summary><SquareCode aria-hidden />{t('代码执行轨迹图', 'Execution trace')}<ChevronDown aria-hidden /></summary>
    {started && <TraceEditor space={space} />}
  </details>
}

function TraceEditor({ space }: { space: string }) {
  const { t } = useLanguage()
  const [language, setLanguage] = useState('local')
  const [source, setSource] = useState('')
  const [values, setValues] = useState('')
  const run = useMutation({
    gcTime: 0, networkMode: 'always',
    mutationFn: async () => {
      if (!/^-?\d+(?:(?:\s+|\s*,\s*)-?\d+)*$/.test(values.trim()) && values.trim())
        throw new Error(t('请用空格或逗号分隔整数。', 'Separate integers with spaces or commas.'))
      const numbers = values.trim() ? values.trim().split(/[\s,]+/).map(Number) : []
      if (language !== 'local')
        return request<Frame[]>('/' + space + '/trace', 'POST', { language, source, inputs: numbers })
      return offlineTrace(source, numbers, t)
    },
  })
  return <>
    <fieldset className="om-trace-editor" disabled={run.isPending}>
      <label className="om-runtime">{t('执行环境', 'Runtime')}
        <select value={language} onChange={e => {
          setLanguage(e.target.value)
          run.reset()
        }}>
          <option value="local">{t('本机 · Python 子集', 'Offline · Python subset')}</option>
          <option value="python" disabled={!server}>Docker · Python</option>
          <option value="c" disabled={!server}>Docker · C</option>
          <option value="cpp" disabled={!server}>Docker · C++</option>
        </select>
      </label>
      <p className="om-muted-note">{language === 'local'
        ? t('每行一条赋值语句，最多 128 步。用 input 读取整数，用 Node 创建节点。', 'One assignment per line, up to 128 steps. Read integers from input and create nodes with Node.')
        : (language === 'python'
          ? t('用 input 数组读取整数。', 'Read integers from the input list. ')
          : t('从 main 开始逐行运行，从标准输入读取整数。', 'Step through main and read integers from stdin. ')) +
          t('仅发送下方代码和整数到 ', 'Only this source and input will be sent to ') + server}
      </p>
      <label>{t('源代码', 'Source code')}
        <textarea spellCheck={false} value={source} rows={5} maxLength={8192}
          onChange={e => { setSource(e.target.value); run.reset() }} />
      </label>
      <div className="om-trace-run">
        <label>{t('整数输入', 'Integer input')}
          <input value={values} maxLength={800} onChange={e => { setValues(e.target.value); run.reset() }} />
        </label>
        <button className="primary" disabled={!source.trim()} onClick={() => run.mutate()}>
          <Play aria-hidden />{run.isPending ? t('正在运行…', 'Running…')
            : language === 'local' ? t('运行代码', 'Run code') : t('发送到服务器运行', 'Send and run on hub')}
        </button>
      </div>
    </fieldset>
    {run.isError && <p role="alert">{language === 'local' ? run.error.message
      : t(run.error.message, 'Trace failed. Check the code, input and Docker status. Limit of 128 steps and 8 seconds.')}</p>}
    {run.data && <Playback key={run.submittedAt} frames={run.data} source={source} />}
  </>
}
