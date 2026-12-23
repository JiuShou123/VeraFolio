import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { request } from './api'
import { server } from './storage'
import { TraceHeap } from './TraceHeap'
import { examples, offlineTrace, type Frame } from './offlineTrace'
import { useLanguage } from './language'
import './trace.css'

const input = [3, 5, 8]
type Example = keyof typeof examples

function Playback({ source, frames }: { source: string, frames: Frame[] }) {
  const { t } = useLanguage()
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
    if (predict && pointer && target && step === at + 1) {
      const actual = next.pointer_edges[pointer] ?? 'null'
      check({ correct: actual === target, actual: pointer + ' → ' + actual })
    } else check(undefined)
    const upcoming = frames[step + 1]
    if (!upcoming || !Object.hasOwn(upcoming.pointer_edges, pointer)) choose('')
    setTarget('')
    setStep(step)
  }
  return <section aria-label={t('执行快照', 'Execution snapshot')}>
    <nav aria-label={t('单步执行', 'Playback')} onKeyDown={e => {
      const step = new Map([['ArrowLeft', at - 1], ['ArrowRight', at + 1], ['Home', 0], ['End', end]]).get(e.key)
      if (step === undefined) return
      e.preventDefault()
      go(Math.max(0, Math.min(step, end)))
    }}>
      <button aria-label={t('回到第一步', 'Reset')} disabled={!at} onClick={() => go(0)}>|&lt;</button>
      <button aria-label={t('上一步', 'Previous step')} disabled={!at} onClick={() => go(at - 1)}>&lt;</button>
      <span aria-live="polite">{t('步骤', 'Step')} {frame.step}/{frames.length}</span>
      <button aria-label={t('下一步', 'Next step')} disabled={at === end} onClick={() => go(at + 1)}>&gt;</button>
      <button aria-label={t('最后一步', 'Last step')} disabled={at === end} onClick={() => go(end)}>&gt;|</button>
    </nav>
    <code aria-current="step">{frame.line}　{source.split('\n')[frame.line - 1]}</code>
    {answer && <p role="status" className={'om-badge om-badge-' + (answer.correct ? 'ok' : 'err')}>
      {answer.correct ? t('预测正确', 'Correct') : t('预测不符', 'Mismatch')} · {answer.actual}
    </p>}
    {Object.entries(frame.array_slots).map(([name, slots]) => <div key={name} className="om-trace-array">
      <code>{name}</code><div data-stack={name === 'stack'}>{slots.map((value, i) =>
        <span key={i} data-change={frames[at - 1]?.array_slots[name]?.[i] !== value}>
          <small>{i}</small>{value}{name === 'stack' && frame.stack_vars.top === String(i) && ' ← top'}
        </span>)}</div>
    </div>)}
    {Object.entries(frame.stack_vars).map(([name, value]) => <code key={name}>{name} = {value} </code>)}
    {Object.keys(frame.heap_nodes).length > 0 && <>
      <label className="om-forecast">
        <input type="checkbox" checked={predict} onChange={e => {
          enable(e.target.checked); choose(''); setTarget(''); check(undefined)
        }} />{t('预测下一步指针', 'Predict next pointer')}
      </label>
      {predict && pointers.length > 0 && <fieldset className="om-prediction">
        <legend className="om-muted-note">{t('选指针，再用笔划到目标或从列表选择。', 'Pick a pointer and draw to a node or choose its target.')}</legend>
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
      {Object.entries(frame.heap_nodes).map(([name, value]) => <code key={name}>{name} · {value}</code>)}
    </>}
    <div>{Object.entries(frame.pointer_edges).map(([name, value]) =>
      <code key={name} data-change={changes.has(name)}>{name} → {value ?? 'null'} </code>)}</div>
  </section>
}

export function ExecutionTraceDiagram({ space }: { space: string }) {
  const { t } = useLanguage()
  const [started, setStarted] = useState(false)
  return <details className="om-panel-card om-trace" onToggle={event => {
    if (event.currentTarget.open) setStarted(true)
  }}>
    <summary>{t('代码执行轨迹图', 'Execution trace')}</summary>
    {started && <TraceEditor space={space} />}
  </details>
}

function TraceEditor({ space }: { space: string }) {
  const { t } = useLanguage()
  const [language, setLanguage] = useState('local')
  const [example, setExample] = useState<Example>('list')
  const [source, setSource] = useState(examples.list)
  const [values, setValues] = useState(input.join(' '))
  const [selected, select] = useState(() => offlineTrace(examples.list, input))
  const labels = {
    list: t('双向链表', 'Doubly linked list'), ring: t('循环队列', 'Circular queue'), stack: t('栈', 'Stack'),
    avl: t('AVL 左旋', 'AVL rotation'), bplus: t('B+ 树叶节点', 'B+ leaf links'), graph: t('有向图', 'Directed graph'),
  }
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
    onSuccess: select,
  })
  return <>
    <fieldset disabled={run.isPending}>
      <label>{t('示例程序', 'Example')}
        <select value={example} onChange={e => {
          const name = e.target.value as Example
          setExample(name)
          setLanguage('local')
          setSource(examples[name])
          setValues(input.join(' '))
          run.reset()
          select(offlineTrace(examples[name], input))
        }}>
          {Object.entries(labels).map(([name, label]) => <option key={name} value={name}>{label}</option>)}
        </select>
      </label>
      <label>{t('执行环境', 'Runtime')}
        <select value={language} onChange={e => {
          setLanguage(e.target.value)
          select([])
          run.reset()
        }}>
          <option value="local">{t('本机 · Python 子集', 'Offline · Python subset')}</option>
          <option value="python" disabled={!server}>Docker · Python</option>
          <option value="c" disabled={!server}>Docker · C</option>
          <option value="cpp" disabled={!server}>Docker · C++</option>
        </select>
      </label>
      <p className="om-muted-note">{language === 'local'
        ? t('每行写一条赋值语句。用 input[0] 访问输入，用 Node(3) 创建节点。最多 128 步。', 'One assignment per line. Read input[0] or create Node(3). Up to 128 steps.')
        : (language === 'python'
          ? t('用 input[0] 访问输入。', 'Read input[0]. ')
          : t('从 main 开始逐行运行，从标准输入读取整数。', 'Step through main and read integers from stdin. ')) +
          t('仅发送下方代码和整数到 ', 'Only this source and input will be sent to ') + server}
      </p>
      <label>{t('源代码', 'Source code')}
        <textarea spellCheck={false} value={source} rows={5} maxLength={8192}
          onChange={e => { setSource(e.target.value); select([]); run.reset() }} />
      </label>
      <label>{t('整数输入', 'Integer input')}
        <input value={values} maxLength={800} onChange={e => { setValues(e.target.value); select([]); run.reset() }} />
      </label>
      <button className="primary" onClick={() => { select([]); run.mutate() }}>{run.isPending
        ? t('正在运行…', 'Running…')
        : language === 'local' ? t('运行代码', 'Run code') : t('发送到服务器运行', 'Send and run on hub')}</button>
    </fieldset>
    {run.isError && <p role="alert">{language === 'local' ? run.error.message
      : t(run.error.message, 'Trace failed. Check the code, input and Docker status. Limit of 128 steps and 8 seconds.')}</p>}
    {selected.length > 0 && <Playback key={example} frames={selected} source={source} />}
  </>
}
