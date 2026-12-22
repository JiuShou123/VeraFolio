import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronDown, Files, Search, Text, Upload } from 'lucide-react'
import { useState } from 'react'
import { EmbeddingApproval, request, type Citation, type Workbench } from './api'

type SourceDocument = {
  id: string
  name: string
  page_count: number
  chapter: string
  topics: string[]
  excluded_pages: number[]
  scan_pages: number[]
}

export function Remove({
  type,
  name,
  path,
  onRemoved,
}: {
  type: '资料' | '空间' | '学习记录'
  name: string
  path: string
  onRemoved: () => void
}) {
  const [confirming, setConfirming] = useState(false)
  const history = type === '学习记录'
  const remove = useMutation({
    networkMode: 'always',
    mutationFn: () => request<void>(path, 'DELETE', history ? { confirm: true } : undefined),
    onSuccess: async () => {
      await onRemoved()
      setConfirming(false)
    },
  })
  return (
    <div className="remove">
      {confirming ? (
        <>
          {history ? (
            <p>仅删除「{name}」的已交卷记录、已完成练习及相关异议，保留资料和未交卷草稿。删除后无法撤销。</p>
          ) : (
            <p>将永久删除「{name}」及{type === '空间' ? '全部资料和学习记录' : '正文和索引'}，无法撤销。</p>
          )}
          <div className="flex gap-2 flex-wrap">
            <button disabled={remove.isPending} onClick={() => setConfirming(false)}>
              取消删除
            </button>
            <button disabled={remove.isPending} className="danger" onClick={() => remove.mutate()}>
              永久删除{type}
            </button>
          </div>
          {remove.error && (
            <p role="alert">
              {remove.error instanceof TypeError ? '删除失败，请检查连接后重试。' : remove.error.message}
            </p>
          )}
        </>
      ) : (
        <>
          <button
            className="danger"
            onClick={() => {
              remove.reset()
              setConfirming(true)
            }}
          >
            删除{type}
          </button>
          {history && remove.isSuccess && <p aria-live="polite">已删除本空间的学习记录。</p>}
        </>
      )}
    </div>
  )
}

export function useDocuments(space: string, enabled = true) {
  return useQuery({
    queryKey: ['documents', space],
    queryFn: () => request<SourceDocument[]>('/' + space + '/documents'),
    enabled,
    gcTime: 0,
  })
}

export function QuestionEntry({ space, citation, topics }: {
  space: string
  citation: Citation
  topics: string[]
}) {
  const client = useQueryClient()
  const [judgement, setJudgement] = useState(false)
  const [confirmed, setConfirmed] = useState(false)
  const submit = useMutation({
    networkMode: 'always',
    mutationFn: (form: HTMLFormElement) => {
      const values = new FormData(form)
      return request('/' + space + '/questions', 'POST', {
        document_id: citation.document_id,
        page: citation.page,
        topic: values.get('topic'),
        prompt: values.get('prompt'),
        options: judgement ? ['√', '×'] : String(values.get('options')).trim().split(/\r?\n/),
        answer: values.get('answer'),
        confirm: confirmed,
      })
    },
    onSuccess: async (_, form) => {
      form.reset()
      setConfirmed(false)
      setJudgement(false)
      await client.invalidateQueries({ queryKey: ['space', space] })
    },
  })
  return (
    <details className="materials">
      <summary>从本页录入试题</summary>
      {!topics.length ? <p>请在学习资料中为本页添加考点。</p> : (
        <form aria-label="录入试题" onSubmit={event => {
          event.preventDefault()
          submit.mutate(event.currentTarget)
        }}>
          <p>{citation.document} · 第 {citation.page} 页</p>
          <fieldset disabled={submit.isPending} onChange={() => {
            setConfirmed(false)
            submit.reset()
          }}>
            <label>所属考点
              <select name="topic" required>{topics.map(topic => <option key={topic}>{topic}</option>)}</select>
            </label>
            <label>题型
              <select value={judgement ? 'judge' : 'choice'} onChange={event => setJudgement(event.target.value === 'judge')}>
                <option value="choice">单选题</option>
                <option value="judge">判断题</option>
              </select>
            </label>
            <label>题干<textarea name="prompt" rows={2} required maxLength={2048} /></label>
            {!judgement && <label>四个选项（按 A 至 D 的顺序，每行一个）
              <textarea name="options" rows={4} required />
            </label>}
            <label>标准答案
              <select key={String(judgement)} name="answer" defaultValue="" required>
                <option value="" disabled>请选择</option>
                {[...(judgement ? '√×' : 'ABCD')].map(key => <option key={key}>{key}</option>)}
              </select>
            </label>
          </fieldset>
          <p>录入时已知答案，答对此题不计入独立正确记录。</p>
          <label>
            <input type="checkbox" checked={confirmed} disabled={submit.isPending}
              onChange={event => setConfirmed(event.target.checked)} /> 我已核对题目、答案和出处
          </label>
          <button className="primary" disabled={!confirmed || submit.isPending}>确认录入</button>
          {submit.isSuccess && <p role="status">已录入个人题库，可继续录题或开始测验。</p>}
          {submit.error && <p role="alert">{submit.error instanceof TypeError ? '录入失败，请检查连接。' : submit.error.message}</p>}
        </form>
      )}
    </details>
  )
}

export function Materials({ workbench, refresh }: {
  workbench: Workbench
  refresh: (document?: string, excluded?: number[]) => Promise<void>
}) {
  const { id: space, quiz_pending: quizPending } = workbench
  const path = '/' + space + '/documents'
  const documents = useDocuments(space)
  const [importing, setImporting] = useState<'pdf' | 'text' | null>(null)
  const [editing, setEditing] = useState('')
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [failure, setFailure] = useState('')
  const [searching, setSearching] = useState(false)
  const [approval, setApproval] = useState<{
    preview: EmbeddingApproval['preview']
    confirm: () => void
  }>()
  const [result, setResult] = useState<{
    sources: SourceDocument[] | undefined
    hits: (Citation & { document_id: string })[]
  }>()

  async function search(query: string, embedding_consent?: EmbeddingApproval['preview']) {
    setSearching(true)
    setFailure('')
    setResult(undefined)
    try {
      const hits = await request<(Citation & { document_id: string })[]>('/' + space + '/search', 'POST', {
        query,
        embedding_consent,
      })
      setResult({ sources: documents.data, hits })
    } catch (error) {
      if (error instanceof EmbeddingApproval)
        return setApproval({ preview: error.preview, confirm: () => search(query, error.preview) })
      setFailure('无法检索资料，请检查连接后重试。')
    } finally {
      setSearching(false)
    }
  }

  async function save(suffix: string, method: string, body: object) {
    setSaving(true)
    setResult(undefined)
    setMessage('')
    setFailure('')
    try {
      const added = await request<SourceDocument | undefined>(path + suffix, method, body)
      if (added) {
        setEditing(added.id)
        setImporting(null)
      }
      if ('excluded_pages' in body && Array.isArray(body.excluded_pages))
        await refresh(suffix.slice(1), body.excluded_pages)
      else await refresh()
      setMessage(added ? '已导入，请核对学习范围。' : '已保存。')
    } catch (error) {
      if (error instanceof EmbeddingApproval) {
        const { preview } = error
        return setApproval({
          preview,
          confirm: () => {
            if (body instanceof FormData) body.set('embedding_consent', JSON.stringify(preview))
            else body = { ...body, embedding_consent: preview }
            void save(suffix, method, body)
          },
        })
      }
      setFailure(
        '尚未保存。' +
          (error instanceof Error && !(error instanceof TypeError) ? error.message : '请检查连接后重试。'),
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="materials" aria-label="学习资料">
      <div className="om-section-header">
        <h2 className="om-section-title">
          <Files aria-hidden />
          学习资料
        </h2>
        {!!documents.data?.length && (
          <span className="om-badge">{documents.data.length} 份</span>
        )}
      </div>
      <p>默认仅在本地检索。使用外部向量服务前，请逐次确认待发送的内容。</p>
      {documents.error && <p role="alert">无法读取资料，请刷新重试。</p>}
      <fieldset disabled={saving || searching || !!approval}>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            aria-expanded={importing === 'pdf'}
            onClick={() => setImporting(importing === 'pdf' ? null : 'pdf')}
          >
            <Upload aria-hidden />
            上传 PDF
          </button>
          <button
            aria-expanded={importing === 'text'}
            onClick={() => setImporting(importing === 'text' ? null : 'text')}
          >
            <Text aria-hidden />
            粘贴文字
          </button>
        </div>
        {importing === 'pdf' && (
          <form
            onSubmit={(event) => {
              event.preventDefault()
              save('/pdf', 'POST', new FormData(event.currentTarget))
            }}
          >
            <label>
              选择 PDF 文件
              <input name="file" type="file" accept=".pdf,application/pdf" required />
            </label>
            <button className="primary">导入 PDF</button>
          </form>
        )}
        {importing === 'text' && (
          <form
            onSubmit={(event) => {
              event.preventDefault()
              save('', 'POST', Object.fromEntries(new FormData(event.currentTarget)))
            }}
          >
            <label>
              资料名称
              <input name="name" required maxLength={255} pattern=".*\S.*" />
            </label>
            <label>
              资料正文
              <textarea name="text" required rows={5} placeholder="空行分隔的段落各计为一页" />
            </label>
            <button className="primary">导入文字</button>
          </form>
        )}
        {!documents.error &&
          documents.data?.map((doc) => (
            <div className="source" key={doc.id}>
              <button
                className="source-title"
                aria-expanded={editing === doc.id}
                onClick={() => setEditing(editing === doc.id ? '' : doc.id)}
              >
                <strong>{doc.name}</strong>
                <span>共 {doc.page_count} 页</span>
                <ChevronDown aria-hidden />
              </button>
              {doc.scan_pages.length ? (
                <p className="scan">第 {doc.scan_pages.join('、')} 页未解析，请展开资料补录扫描页文字。</p>
              ) : (
                <span className="om-badge om-badge-ok self-start">全部已解析</span>
              )}
              {doc.excluded_pages.length > 0 && <p>已排除第 {doc.excluded_pages.join('、')} 页</p>}
              {editing === doc.id &&
                doc.scan_pages.map((page) => (
                  <form
                    key={page}
                    onSubmit={(event) => {
                      event.preventDefault()
                      save(
                        '/' + doc.id + '/pages/' + page,
                        'PUT',
                        Object.fromEntries(new FormData(event.currentTarget)),
                      )
                    }}
                  >
                    <label>
                      补录第 {page} 页<textarea name="text" required rows={3} />
                    </label>
                    <button>保存补录</button>
                  </form>
                ))}
              {editing === doc.id && (
                <form
                  onSubmit={(event) => {
                    event.preventDefault()
                    const values = new FormData(event.currentTarget)
                    const excluded_pages = values.getAll('excluded').map(Number)
                    if (quizPending) return void save('/' + doc.id, 'PATCH', { excluded_pages })
                    save('/' + doc.id, 'PATCH', {
                      chapter: values.get('chapter'),
                      topics: String(values.get('topics'))
                        .split('\n')
                        .map((item) => item.trim())
                        .filter(Boolean),
                      excluded_pages,
                    })
                  }}
                >
                  {quizPending ? <p>交卷后可编辑章节和考点。排除资料页会移除相关试题及作答。</p> : (
                    <>
                      <label>
                        章节草稿
                        <input name="chapter" defaultValue={doc.chapter} required maxLength={80} />
                      </label>
                      <label>
                        考点草稿（每行一个）
                        <textarea name="topics" defaultValue={doc.topics.join('\n')} rows={3} />
                      </label>
                    </>
                  )}
                  <fieldset>
                    <legend>排除页不会出现在检索或引用中</legend>
                    <div className="pages">
                      {Array.from({ length: doc.page_count }, (_, i) => i + 1).map((number) => (
                        <label key={number}>
                          <input
                            type="checkbox"
                            name="excluded"
                            value={number}
                            defaultChecked={doc.excluded_pages.includes(number)}
                          />
                          排除第 {number} 页
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  <button className="primary">保存范围</button>
                </form>
              )}
              {editing === doc.id && (
                <Remove
                  type="资料"
                  name={doc.name}
                  path={path + '/' + doc.id}
                  onRemoved={() => {
                    setResult(undefined)
                    setEditing('')
                    setMessage('已删除资料。')
                    void refresh(doc.id)
                  }}
                />
              )}
            </div>
          ))}
        {!quizPending && !documents.error && !!documents.data?.length && (
          <form
            className="follow-up"
            onSubmit={(event) => {
              event.preventDefault()
              search(String(new FormData(event.currentTarget).get('query')))
            }}
          >
            <label>
              追问资料
              <input
                name="query"
                placeholder="例如 rear 指向哪里？"
                required
                maxLength={500}
                pattern=".*\S.*"
              />
            </label>
            <button className="primary">
              <Search aria-hidden />
              查原文
            </button>
          </form>
        )}
      </fieldset>
      {approval && (
        <section className="detail wrap-anywhere" aria-label="向量服务外发预览">
          <h3>向量服务外发预览</h3>
          <p>{approval.preview.provider} · {approval.preview.model}</p>
          {approval.preview.passages.map((line, i) => (
            <blockquote key={i} className="whitespace-pre-wrap">{line}</blockquote>
          ))}
          <p>本次授权仅用于计算向量，不包含向对话模型发送资料的权限。</p>
          <button onClick={() => setApproval(undefined)}>取消外发</button>
          <button className="primary" onClick={() => {
            setApproval(undefined)
            approval.confirm()
          }}>仅授权本次请求</button>
        </section>
      )}
      {failure && <p role="alert">{failure}</p>}
      <p role="status">{saving ? '正在保存…' : searching ? '正在检索…' : message}</p>
      {!quizPending && !documents.error &&
        result &&
        result.sources === documents.data &&
        (result.hits.length ? (
          result.hits.map((hit) => (
            <section key={hit.document_id + hit.page} className="detail" aria-label="资料原文证据">
              <h3>
                {hit.document} · 第 {hit.page} 页
              </h3>
              {/\bmod\b|[=＋+−×÷∑∫]/i.test(hit.passage) ? (
                <mark className="passage-formula" tabIndex={0}>
                  {hit.passage}
                </mark>
              ) : (
                <mark>{hit.passage}</mark>
              )}
              <details>
                <summary>查看整页</summary>
                <p className="whitespace-pre-wrap">{hit.page_text}</p>
              </details>
            </section>
          ))
        ) : (
          <p role="status">当前资料无法确认，请换个关键词或补充原文。</p>
        ))}
    </section>
  )
}
