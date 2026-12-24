import { useMutation, useQuery } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, RefreshCw, RotateCcw, SlidersHorizontal, Workflow } from 'lucide-react'
import { useContext, useState } from 'react'
import { request, type Citation } from './api'
import { useLanguage } from './language'
import { Privacy } from './Privacy'
import { server } from './storage'
import { fingerprint, type Insight, type SelectionPreview } from './study'
import './insights.css'

function Diagram({ steps }: Pick<Insight, 'steps'>) {
  const { t } = useLanguage()
  const [step, go] = useState(0)
  const { label, detail, nodes, focus } = steps[step]
  return <figure aria-label={t('配套图示', 'Interactive diagram')}>
    <div aria-live="polite">
      <figcaption>{label}</figcaption>
      <ol>{nodes.map((node, index) => <li key={index} aria-current={index === focus ? 'step' : undefined}>
        {node}
      </li>)}</ol>
      <p>{detail}</p>
    </div>
    <div className="flex items-center gap-2">
      <button aria-label={t('上一步', 'Previous step')} disabled={!step} onClick={() => go(step - 1)}><ChevronLeft /></button>
      <span className="tabular-nums">{step + 1} / {steps.length}</span>
      <button aria-label={t('下一步', 'Next step')} disabled={step + 1 === steps.length} onClick={() => go(step + 1)}><ChevronRight /></button>
      <button className="ml-auto" onClick={() => go(0)}><RotateCcw aria-hidden />{t('重置', 'Reset')}</button>
    </div>
  </figure>
}

type Result = { content: Insight | null }

export function Insights({ citation, topicIndex, topic, configure }: {
  citation: Citation; topicIndex: number; topic: string; configure: () => void
}) {
  const { space, tutorAvailable } = useContext(Privacy)!
  const { t, output } = useLanguage()
  const { document_id, page, passage, page_text } = citation
  const path = '/' + space + '/study/selection'
  const cache = useQuery({
    queryKey: ['insights', space, topicIndex, citation],
    gcTime: 0,
    queryFn: async () => {
      const anchor = {
        document_id: document_id ?? space, unit_index: page, fingerprint: await fingerprint(citation),
        quote: passage, start: Array.from(page_text.slice(0, page_text.indexOf(passage))).length, field: 'source',
      }
      const target = { anchor, topic_index: topicIndex }
      const { content } = await request<Result>(path, 'POST', target)
      return { target, content }
    },
  })
  const generate = useMutation({
    networkMode: 'always', gcTime: 0,
    mutationFn: (consent?: SelectionPreview) => {
      const query = (output === 'en-US'
        ? 'Explain this passage in plain language. Show changes or relationships step by step. Return only JSON. Use 2 to 8 steps, 1 to 6 short node labels per step, and a zero-based focus index. '
        : '用简洁的语言解释原文，逐步图解变化过程或概念关系。只返回 JSON，含 2 至 8 步，每步用 1 至 6 个短标签表示节点，focus 为当前节点下标，从 0 起算。') +
        '{"summary":"…","steps":[{"label":"…","nodes":["…"],"focus":0,"detail":"…"}]} ' + topic
      return request<Result | { preview: SelectionPreview }>(path, 'POST', {
        ...cache.data!.target, query, output_language: output, preview: !consent, consent,
      })
    },
    onSuccess: result => {
      if ('content' in result) void cache.refetch()
    },
  })
  if (cache.isError) return <button onClick={() => cache.refetch()}>{t('重新读取解析', 'Reload explanation')}</button>
  if (cache.isPending) return <p role="status">{t('正在读取解析…', 'Loading explanation…')}</p>
  const { content } = cache.data
  const preview = generate.data && 'preview' in generate.data ? generate.data.preview : undefined
  const retry = t('重新生成', 'Regenerate')
  return <section className="om-insights" aria-label={t('AI 解析', 'AI explanation')}>
    {content && <div className="flex items-center justify-between">
      <span className="text-[var(--status-ok-fg)]">{server ? t('已保存到服务器', 'Saved on server') : t('已缓存于本地', 'Cached locally')}</span>
      <button disabled={!tutorAvailable || generate.isPending} title={retry} aria-label={retry}
        onClick={() => generate.mutate(undefined)}><RefreshCw /></button>
    </div>}
    {generate.isPending ? <p role="status">{generate.variables
      ? t('正在生成解析与图示…', 'Generating explanation and diagram…')
      : t('正在准备外发预览…', 'Preparing preview…')}</p>
    : tutorAvailable && preview?.output_language === output ? <div className="grid gap-2">
      <h3>{t('外发预览', 'Request preview')}</h3>
      <p>{preview.provider} · {preview.model} · {preview.output_language}</p>
      <blockquote className="om-cite-quote whitespace-pre-wrap">{preview.quote}</blockquote>
      <details>
        <summary>{t('查看生成指令', 'Review instructions')}</summary>
        {preview.playbook && <p>{preview.playbook}</p>}
        <p>{preview.query}</p>
      </details>
      <div className="flex flex-wrap gap-2">
        <button onClick={() => generate.reset()}>{t('取消外发', 'Cancel request')}</button>
        <button className="primary" onClick={() => generate.mutate(preview)}>{t('仅发送本次', 'Allow once')}</button>
      </div>
    </div> : tutorAvailable && !content && <button className="om-insight-create" onClick={() => generate.mutate(undefined)}>
      <Workflow aria-hidden />{t('生成 AI 解析与配套图示', 'Generate AI explanation and diagram')}
    </button>}
    {generate.isError && <p role="alert">{generate.variables
      ? t('未能生成有效图示，请检查模型与连接后重试。', 'No valid diagram returned. Check the model and connection, then retry.')
      : t('无法准备外发，请检查原文、教材约定与模型配置。', 'Check the source, conventions and model settings before sharing.')}</p>}
    {content && <>
      <p className="om-insight-copy">{content.summary}</p>
      <Diagram key={JSON.stringify(content)} steps={content.steps} />
    </>}
    {!tutorAvailable && (server
      ? <p className="om-muted-note">{t('生成解析需要先在服务器配置模型。', 'Set up a model on the server to generate explanations.')}</p>
      : <div className="om-insight-setup">
        <p>{t('连接模型后可生成解析和图解。发送前可核对原文和接收方。', 'Connect a model for explanations and diagrams. Review the passage and recipient before sending.')}</p>
        <button type="button" onClick={configure}><SlidersHorizontal aria-hidden />{t('连接模型', 'Connect a model')}</button>
      </div>)}
  </section>
}
