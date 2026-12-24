import { Minus, Plus, RotateCcw } from 'lucide-react'
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useLanguage } from './language'

export function ZoomView({ children }: { children: ReactNode }) {
  const { t } = useLanguage()
  const [zoom, setZoom] = useState(1)
  const viewport = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x: number; y: number } | null>(null)
  const center = useRef([.5, .5])
  useLayoutEffect(() => {
    const el = viewport.current!
    let width: number, height: number
    function position() {
      width = el.clientWidth
      height = el.clientHeight
      el.scrollLeft = center.current[0] * el.scrollWidth - el.clientWidth / 2
      el.scrollTop = center.current[1] * el.scrollHeight - el.clientHeight / 2
    }
    function remember() {
      // Browsers clamp the offset on rotation before ResizeObserver runs.
      if (!width || !height || width !== el.clientWidth || height !== el.clientHeight) return
      center.current = [(el.scrollLeft + width / 2) / el.scrollWidth, (el.scrollTop + height / 2) / el.scrollHeight]
    }
    position()
    const observer = new ResizeObserver(position)
    observer.observe(el)
    observer.observe(el.firstElementChild!)
    el.addEventListener('scroll', remember)
    return () => {
      observer.disconnect()
      el.removeEventListener('scroll', remember)
    }
  }, [zoom])
  return <>
    <div className="zoom-controls">
      <button type="button" aria-label={t('缩小','Zoom out')} disabled={zoom === 1} onClick={() => setZoom(zoom - .5)}><Minus aria-hidden /></button>
      <output>{zoom}×</output>
      <button type="button" aria-label={t('放大','Zoom in')} disabled={zoom === 4} onClick={() => setZoom(zoom + .5)}><Plus aria-hidden /></button>
      <button type="button" aria-label={t('重置缩放','Reset zoom')} onClick={() => {
        center.current = [.5, .5]
        setZoom(1)
      }}><RotateCcw aria-hidden /></button>
    </div>
    <div className="zoom-window" ref={viewport} tabIndex={0} role="group"
      aria-label={t('放大后拖动或用方向键平移','Zoom in and drag or use arrow keys to pan')}
      onPointerDown={e => {
        if (zoom === 1 || e.pointerType === 'touch') return
        e.currentTarget.setPointerCapture(e.pointerId)
        drag.current = { x: e.clientX + e.currentTarget.scrollLeft, y: e.clientY + e.currentTarget.scrollTop }
      }}
      onLostPointerCapture={() => { drag.current = null }}
      onPointerMove={e => {
        if (drag.current) e.currentTarget.scrollTo(drag.current.x - e.clientX, drag.current.y - e.clientY)
      }}>
      <div style={{ width: zoom * 100 + '%', cursor: zoom > 1 ? 'grab' : undefined }}>{children}</div>
    </div>
  </>
}
