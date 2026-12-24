import { createContext, useContext, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { CaseSensitive, RotateCcw } from 'lucide-react'
import { useLanguage } from './language'
import './reader.css'

const key = 'verafolio.reader'
type Display = { size: number | null; width: number | null; font: 'serif' | 'sans'; paper: 'auto' | 'cream' | 'white' | 'mint' }
const defaults: Display = { size: null, width: null, font: 'serif', paper: 'auto' }
const Reader = createContext<{ value: Display; change: (patch: Partial<Display>) => void } | null>(null)

function loadDisplay(): Display {
  const raw = localStorage.getItem(key)
  if (raw === null) return defaults
  const { size, width, font, paper } = JSON.parse(raw)
  if ((size !== null && !(Number.isInteger(size) && size >= 14 && size <= 24)) ||
    (width !== null && !(Number.isInteger(width) && width >= 48 && width <= 104)) ||
    !['serif','sans'].includes(font) || !['auto','cream','white','mint'].includes(paper))
    throw new Error('Invalid reading preferences')
  return { size, width, font, paper }
}

export function ReaderPage({ children }: { children: ReactNode }) {
  const [value, setValue] = useState(loadDisplay)
  function change(patch: Partial<Display>) {
    const next = { ...value, ...patch }
    localStorage.setItem(key, JSON.stringify(next))
    setValue(next)
  }
  return <Reader.Provider value={{ value, change }}>
    <div className="om-focus-inner" data-paper={value.paper} data-type={value.font} style={{
      '--reader-size': value.size && value.size + 'px',
      '--measure': value.width && value.width + 'ch',
    } as CSSProperties}>{children}</div>
  </Reader.Provider>
}

export function ReaderDisplayControls() {
  const { value, change } = useContext(Reader)!
  const [open, setOpen] = useState(false)
  const [autoSize, setAutoSize] = useState(17)
  const panel = useRef<HTMLDivElement>(null)
  const id = useId()
  const { t } = useLanguage()
  const name = t('阅读设置', 'Reading settings')
  useLayoutEffect(() => {
    if (!open) return
    const el = panel.current!
    const resize = new ResizeObserver(() => setAutoSize(parseFloat(getComputedStyle(el).getPropertyValue('--reader-auto-size'))))
    resize.observe(el.closest('.om-pane-center')!)
    return () => resize.disconnect()
  }, [open])
  const size = (value.size ?? autoSize) + 'px'
  const width = value.width ? value.width + 'ch' : t('自动','Auto')
  return <>
    <button type="button" className="reader-toggle" aria-label={name} title={name}
      aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(!open)}><CaseSensitive aria-hidden /></button>
    {open && <div className="reader-settings" ref={panel} id={id} role="group" aria-label={name}>
      <label>{t('字号', 'Text size')} · {size}
        <input type="range" min="14" max="24" aria-valuetext={size} value={value.size ?? autoSize} onChange={e => change({ size: e.target.valueAsNumber })} />
      </label>
      <label>{t('行宽', 'Line width')} · {width}
        <input type="range" min="48" max="104" aria-valuetext={width} value={value.width ?? 76} onChange={e => change({ width: e.target.valueAsNumber })} />
      </label>
      <label>{t('正文字体','Typeface')}
        <select value={value.font} onChange={e => change({ font: e.target.value as Display['font'] })}>
          <option value="serif">{t('衬线体','Serif')}</option>
          <option value="sans">{t('无衬线体','Sans serif')}</option>
        </select>
      </label>
      <label>{t('纸张颜色','Paper')}
        <select value={value.paper} onChange={e => change({ paper: e.target.value as Display['paper'] })}>
          <option value="auto">{t('跟随主题','Theme')}</option>
          <option value="white">{t('白纸','White')}</option>
          <option value="cream">{t('米黄','Cream')}</option>
          <option value="mint">{t('浅绿','Mint')}</option>
        </select>
      </label>
      <button type="button" onClick={() => change(defaults)}><RotateCcw aria-hidden />{t('重置阅读设置','Reset reading settings')}</button>
    </div>}
  </>
}
