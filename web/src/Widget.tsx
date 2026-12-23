import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useLanguage, type Language } from './language'
import { parseWidget, WidgetError } from './widgets'
import charts from '../node_modules/chart.js/dist/chart.umd.min.js?raw'
import mermaid from 'mermaid/dist/mermaid.min.js?raw'
import runtime from './widgetFrame.js?raw'

const titles = { html: 'Interactive HTML', svg: 'SVG', mermaid: 'Mermaid', chart: 'Chart.js', geogebra: 'GeoGebra' }

function frameDocument(kind: string, source: string, ui: Language) {
  let widget
  try {
    widget = parseWidget(kind, source)
  } catch (error) {
    if (error instanceof WidgetError) return null
    throw error
  }
  // srcdoc inherits the native window's CSP. Tauri replaces the nonce token at launch.
  const token = document.getElementById('widget-nonce')!.nonce!
  const nonce = token.startsWith('__') ? crypto.randomUUID() : token
  const library = kind === 'chart' ? charts : kind === 'mermaid' ? mermaid : ''
  const data = JSON.stringify(widget).replaceAll('<', '\\u003c')
  const html = `<!doctype html><html lang="${ui}"><head><meta charset="utf-8">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; connect-src 'none'; script-src 'nonce-${nonce}'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
    <style>
      body{margin:0;color:#131c2e;--accent:#1d4ed8;--muted:#5c6068;--shade:#eff6ff;--border:#cbcbc7;
        font:15px/1.75 "Segoe UI","Microsoft YaHei UI","PingFang SC",system-ui,sans-serif;overflow-wrap:anywhere}
      @media(prefers-color-scheme:dark){
        body{color-scheme:dark;color:#f3f4f6;--accent:#60a5fa;--muted:#a9b4c6;--shade:#172943;--border:#47556c}
        canvas,figure>svg:not(.diagram){background:white;border-radius:7px}
      }
      form{margin:0;display:flex;align-items:center;justify-content:center;gap:8px 14px;flex-wrap:wrap;padding:6px}
      form>*{max-width:100%}label{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
      input,button,select,label{font:inherit;min-height:44px;min-width:44px;max-width:100%;accent-color:var(--accent)}
      button,select{padding:4px 12px;border:1px solid var(--border);border-radius:7px;background:transparent;color:var(--accent)}
      output{font:600 18px Consolas,monospace;color:var(--accent)}
      figure{margin:0;width:100%;overflow-x:auto}
      figure>svg{display:block;margin:auto;width:100%;height:auto;max-height:65rem}
      .diagram{fill:currentColor;stroke:currentColor}
      .diagram text{stroke:none}.diagram path,.diagram polyline{fill:none}
      .diagram .accent{color:var(--accent)}.diagram .muted{color:var(--muted)}
      .diagram .shade{color:var(--shade)}.diagram .ink{color:inherit}
      button[aria-pressed=false]{color:var(--muted);text-decoration:line-through}
      @media(forced-colors:active){body{--accent:LinkText;--muted:GrayText;--shade:Canvas}}
      :focus-visible{outline:2px solid var(--accent);outline-offset:2px}
    </style></head><body><form></form>
    <script nonce="${nonce}">${library}</script>
    <script nonce="${nonce}">const widget=${data};\n${runtime}</script></body></html>`
  return { title: titles[widget.kind], html }
}

export function Widget({ kind, source, onPrompt }: {
  kind: string; source: string; onPrompt: (text: string) => void
}) {
  const { t, ui } = useLanguage()
  const frame = useRef<HTMLIFrameElement>(null)
  const [height, setHeight] = useState(100)
  const doc = useMemo(() => frameDocument(kind, source, ui), [kind, source, ui])
  useLayoutEffect(() => {
    if (!doc) return
    function receive(event: MessageEvent) {
      if (!frame.current || event.source !== frame.current.contentWindow || event.origin !== 'null') return
      const data = event.data
      if (data?.version !== 1) return
      if (data.type === 'resize' && Number.isInteger(data.height) && data.height > 0 && data.height <= 24000)
        setHeight(data.height)
      if (kind === 'html' && data.type === 'prompt' && typeof data.text === 'string' &&
          data.text.trim() && data.text.length <= 500) onPrompt(data.text)
    }
    window.addEventListener('message', receive)
    return () => window.removeEventListener('message', receive)
  }, [doc, kind, onPrompt])
  if (!doc) return <p role="alert" className="om-panel-card">
    {t('无法显示图示。请检查图示类型、数据和控件标签。', 'Cannot display diagram. Check the format, data and control labels.')}
  </p>
  return <iframe ref={frame} sandbox="allow-scripts" title={doc.title} aria-label={doc.title}
    className="block w-full border-0" height={height} srcDoc={doc.html} />
}
