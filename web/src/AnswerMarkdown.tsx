import { memo, useRef, useState, type ReactNode } from 'react'
import { Copy } from 'lucide-react'
import Markdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import rehypeKatex from 'rehype-katex'
import { useLanguage } from './language'
import { codeFence } from './markdown'
import 'katex/dist/katex.min.css'
import './reader.css'
import './AnswerMarkdown.css'

// Markdown otherwise consumes TeX brackets as escapes. Leave literal code alone.
function mathDelimiters(text: string) {
  let fence = ''
  return text.split(/\r?\n/).map(line => {
    const previous = fence
    fence = codeFence(line, fence)
    if (previous || fence || /^(?: {4}|\t)/.test(line)) return line
    return line.replace(/(`+).*?\1|\\[\\$]|\\\((.+?)\\\)|\\\[|\\\]|\$\$(.+?)\$\$/g,
      (match, _, inline, display) => {
        if (inline) return '$' + inline + '$'
        if (display) return '\n$$\n' + display + '\n$$\n'
        if (match === '\\[' || match === '\\]') return '\n$$\n'
        return match
      })
  }).join('\n')
}

function CodeBlock({ children }: { children?: ReactNode }) {
  const { t } = useLanguage()
  const block = useRef<HTMLPreElement>(null)
  const [status, setStatus] = useState<'copy' | 'copied' | 'selected'>('copy')
  async function copy() {
    const source = block.current!
    if (navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(source.innerText.replace(/\n$/, ''))
        setStatus('copied')
        return
      } catch (error) {
        if (!(error instanceof DOMException && error.name === 'NotAllowedError')) throw error
      }
    }
    window.getSelection()!.selectAllChildren(source)
    setStatus('selected')
  }
  return <div className="vf-answer-code">
    <button type="button" onClick={copy} onBlur={() => setStatus('copy')} aria-live="polite">
      <Copy aria-hidden />
      {status === 'copied' ? t('已复制', 'Copied') : status === 'selected' ?
        t('已选中，请手动复制', 'Selected, copy manually') : t('复制代码', 'Copy code')}
    </button>
    <pre ref={block}>{children}</pre>
  </div>
}

const components: Components = {
  h1: ({ children }) => <h2>{children}</h2>,
  pre: CodeBlock,
  table: ({ children }) => <div className="vf-answer-table"><table>{children}</table></div>,
  img: ({ alt }) => <span>{alt}</span>,
  a: ({ href, children }) => href && /^https?:\/\//i.test(href)
    ? <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>
    : <span>{children}</span>,
}

export const AnswerMarkdown = memo(function AnswerMarkdown({ text }: { text: string }) {
  return <div className="om-markdown vf-answer">
    <Markdown components={components} remarkPlugins={[remarkGfm, remarkMath]}
      rehypePlugins={[[rehypeKatex, { trust: false, maxSize: 20, maxExpand: 500 }]]}>
      {mathDelimiters(text)}
    </Markdown>
  </div>
})
