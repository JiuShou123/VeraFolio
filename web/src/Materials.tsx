import { ScanPreview } from './ScanPreview'
import { LinkedFolder } from './LinkedFolder'
import { windowsDesktop, readLinkedFile, type FolderLink } from './folders'
import { server } from './storage'
import { useLanguage } from './language'
import { Figures, locator } from './Reading'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronDown, Files, Search, Text, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { EmbeddingApproval, importDocument, request, stages, type IngestionStage, type Citation, type Workbench, type SourceDocument } from './api'

type Transfer = {
  file: File | FolderLink
  stage: IngestionStage | 'waiting' | 'failed'
  attempt: number
  reason?: string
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
  const { t } = useLanguage()
  const [confirming, setConfirming] = useState(false)
  const history = type === '学习记录'
  const label = t(type, history ? 'history' : type === '空间' ? 'space' : 'source')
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
            <p>{t('仅删除「', 'Delete submitted quizzes, completed practice and disputes for “')}{name}{t('」的已交卷记录、已完成练习及相关异议，保留资料和未交卷草稿。删除后无法撤销。', '”. Sources and unfinished drafts will remain. This cannot be undone.')}</p>
          ) : (
            <p>{t('将永久删除「', 'Permanently delete “')}{name}{t('」及', '” and its ')}{type === '空间' ? t('全部资料和学习记录', 'materials and study history') : t('正文和索引', 'text and index')}{t('，无法撤销。', '. This cannot be undone.')}</p>
          )}
          <div className="flex gap-2 flex-wrap">
            <button disabled={remove.isPending} onClick={() => setConfirming(false)}>
              {t('取消删除', 'Cancel deletion')}
            </button>
            <button disabled={remove.isPending} className="danger" onClick={() => remove.mutate()}>
              {t('永久删除', 'Permanently delete ')}{label}
            </button>
          </div>
          {remove.error && (
            <p role="alert">
              {remove.error instanceof TypeError ? t('删除失败，请检查连接后重试。', 'Deletion failed. Check your connection and retry.') : remove.error.message}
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
            {t('删除', 'Delete ')}{label}
          </button>
          {history && remove.isSuccess && <p aria-live="polite">{t('已删除本空间的学习记录。', 'Study history deleted for this space.')}</p>}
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
  const { t } = useLanguage()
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
      <summary>{t('从本页录入试题', 'Add a question from this page')}</summary>
      {!topics.length ? <p>{t('请在学习资料中为本页添加考点。', 'Add a topic for this page in Sources.')}</p> : (
        <form aria-label={t('录入试题', 'Add a question')} onSubmit={event => {
          event.preventDefault()
          submit.mutate(event.currentTarget)
        }}>
          <p>{citation.document} · {locator(t, citation)}</p>
          <fieldset disabled={submit.isPending} onChange={() => {
            setConfirmed(false)
            submit.reset()
          }}>
            <label>{t('所属考点', 'Topic')}
              <select name="topic" required>{topics.map(topic => <option key={topic}>{topic}</option>)}</select>
            </label>
            <label>{t('题型', 'Question type')}
              <select value={judgement ? 'judge' : 'choice'} onChange={event => setJudgement(event.target.value === 'judge')}>
                <option value="choice">{t('单选题', 'Single choice')}</option>
                <option value="judge">{t('判断题', 'True or false')}</option>
              </select>
            </label>
            <label>{t('题干', 'Question')}<textarea name="prompt" rows={2} required maxLength={2048} /></label>
            {!judgement && <label>{t('四个选项（按 A 至 D 的顺序，每行一个）', 'Four choices (A through D, one per line)')}
              <textarea name="options" rows={4} required />
            </label>}
            <label>{t('标准答案', 'Answer key')}
              <select key={String(judgement)} name="answer" defaultValue="" required>
                <option value="" disabled>{t('请选择', 'Choose one')}</option>
                {[...(judgement ? '√×' : 'ABCD')].map(key => <option key={key}>{key}</option>)}
              </select>
            </label>
          </fieldset>
          <p>{t('录入时已知答案，答对此题不计入独立正确记录。', 'You entered the answer key, so this question cannot count as an independent pass.')}</p>
          <label>
            <input type="checkbox" checked={confirmed} disabled={submit.isPending}
              onChange={event => setConfirmed(event.target.checked)} /> {t('我已核对题目、答案和出处', 'I checked the question, answer and source')}
          </label>
          <button className="primary" disabled={!confirmed || submit.isPending}>{t('确认录入', 'Save question')}</button>
          {submit.isSuccess && <p role="status">{t('已录入个人题库，可继续录题或开始测验。', 'Question saved. Add another or start the quiz.')}</p>}
          {submit.error && <p role="alert">{submit.error instanceof TypeError ? t('录入失败，请检查连接。', 'Unable to save. Check your connection.') : submit.error.message}</p>}
        </form>
      )}
    </details>
  )
}

export function Materials({ workbench, refresh, open }: {
  open: (doc: string, page: number, quiz: boolean | 'visual') => void
  workbench: Workbench
  refresh: (document?: string, excluded?: number[]) => Promise<void>
}) {
  const { t } = useLanguage()
  const { id: space, quiz_pending: quizPending } = workbench
  const path = '/' + space + '/documents'
  const documents = useDocuments(space)
  const [pasting, setPasting] = useState(false)
  const picker = useRef<HTMLInputElement>(null)
  const [queue, setQueue] = useState<Transfer[]>([])
  const [selected, setSelected] = useState<Record<string, number>>({})
  const labels = {
    waiting: t('等待导入', 'Queued'), reading: t('读取', 'Reading'), parsing: t('解析', 'Parsing'),
    extracting: t('提取插图', 'Extracting figures'), chunking: t('切块', 'Chunking'), indexing: t('向量化', 'Indexing'),
  }
  const [editing, setEditing] = useState('')
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<'added' | 'saved' | 'removed'>()
  const [failure, setFailure] = useState('')
  const [searching, setSearching] = useState(false)
  const [approval, setApproval] = useState<{
    preview: EmbeddingApproval['preview']
    confirm: () => void
    cancel?: () => void
  }>()
  const [result, setResult] = useState<{
    sources: SourceDocument[] | undefined
    hits: (Citation & { document_id: string })[]
  }>()

  function discard(file: Transfer['file']) {
    setQueue(items => items.filter(item => item.file !== file))
  }

  async function upload(files: Transfer['file'][], embedding_consent?: EmbeddingApproval['preview']) {
    setSaving(true)
    setMessage(undefined)
    setFailure('')
    setResult(undefined)
    for (const [index, file] of files.entries()) {
      const attempt = (queue.find(item => item.file === file)?.attempt ?? 0) + 1
      function update(stage: Transfer['stage'], reason?: string) {
        setQueue(items => items.map(item => item.file === file ? { file, stage, attempt, reason } : item))
      }
      async function progress(stage: IngestionStage) {
        flushSync(() => update(stage))
        await new Promise(resolve => setTimeout(resolve, 0))
      }
      await progress('reading')
      let doc: SourceDocument
      try {
        const consent = index === 0 ? embedding_consent : undefined
        doc = file instanceof File ? await importDocument(space, file, progress, consent)
          : await request(path + '/stream', 'POST', { file: await readLinkedFile(space, file), stage: progress,
            embedding_consent: consent, link: file })
      } catch (error) {
        if (error instanceof EmbeddingApproval) {
          update('waiting')
          setApproval({ preview: error.preview, confirm: () => upload(files.slice(index), error.preview),
            cancel: () => {
              update('failed', t('已取消外发。', 'Sending cancelled.'))
              if (index + 1 < files.length) void upload(files.slice(index + 1))
            } })
          setSaving(false)
          return
        }
        if (!(error instanceof Error)) throw error
        update('failed', error.message)
        continue
      }
      await refresh()
      if (doc.scan_pages.length) setEditing(doc.id)
      discard(file)
    }
    setSaving(false)
  }

  function enqueue(files: FileList | FolderLink[]) {
    if (saving || searching || approval || !files.length) return
    const batch = [...files]
    setQueue(items => [...items, ...batch.map(file => ({ file, stage: 'waiting' as const, attempt: 0 }))])
    void upload(batch)
  }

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
      setFailure(t('无法检索资料，请检查连接后重试。', 'Search failed. Check your connection and retry.'))
    } finally {
      setSearching(false)
    }
  }

  async function save(suffix: string, method: string, body: object) {
    setSaving(true)
    setResult(undefined)
    setMessage(undefined)
    setFailure('')
    try {
      const added = await request<SourceDocument | undefined>(path + suffix, method, body)
      if (added) {
        setEditing(added.id)
        setPasting(false)
      }
      if ('excluded_pages' in body && Array.isArray(body.excluded_pages))
        await refresh(suffix.slice(1), body.excluded_pages)
      else await refresh()
      setMessage(added ? 'added' : 'saved')
    } catch (error) {
      if (error instanceof EmbeddingApproval) {
        const { preview } = error
        return setApproval({
          preview,
          confirm: () => {
            body = { ...body, embedding_consent: preview }
            void save(suffix, method, body)
          },
        })
      }
      setFailure(
        t('尚未保存。', 'Not saved. ') +
          (error instanceof Error && !(error instanceof TypeError) ? error.message : t('请检查连接后重试。', 'Check your connection and retry.')),
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="materials" aria-label={t('学习资料', 'Study materials')}>
      <div className="om-section-header">
        <h2 className="om-section-title">
          <Files aria-hidden />
          {t('学习资料', 'Study materials')}
        </h2>
        {!!documents.data?.length && (
          <span className="om-badge">{documents.data.length} {t('份', documents.data.length === 1 ? 'source' : 'sources')}</span>
        )}
      </div>
      <p>{t('默认仅在本地检索。使用外部向量服务前，请逐次确认待发送的内容。', 'Search stays local by default. Review each request before sending text to an external embedding provider.')}</p>
      {documents.error && <p role="alert">{t('无法读取资料，请刷新重试。', 'Unable to read sources. Refresh to retry.')}</p>}
      <fieldset disabled={saving || searching || !!approval}>
        <div onDragOver={event => event.preventDefault()} onDrop={event => {
          event.preventDefault()
          enqueue(event.dataTransfer.files)
        }} className="grid grid-cols-2 gap-1.5">
          <input hidden data-import ref={picker} type="file" multiple
            accept=".pdf,.docx,.pptx,.xlsx,.md,.epub,.xmind,.mm,.opml,.png,.jpg,.jpeg,.webp"
            onChange={event => {
              enqueue(event.currentTarget.files!)
              event.currentTarget.value = ''
            }} />
          <button onClick={() => picker.current!.click()}>
            <Upload aria-hidden />
            {t('选择文件', 'Choose files')}
          </button>
          <button aria-expanded={pasting} onClick={() => setPasting(!pasting)}>
            <Text aria-hidden />
            {t('粘贴文字', 'Paste text')}
          </button>
          <p className="col-span-2 rounded-lg border border-dashed p-2">
            {t('或拖放到这里', 'Or drop files here')} · PDF, DOCX, PPTX, XLSX, MD, EPUB, XMind, MM, OPML, PNG, JPG, WebP
          </p>
        </div>
        {windowsDesktop && !server && !quizPending && documents.data &&
          <LinkedFolder space={space} documents={documents.data} enqueue={enqueue} refresh={refresh} />}
        {queue.map(({ file, stage, attempt, reason }) => {
          const name = file instanceof File ? file.name : file.path
          return (
          <div className="source" key={file instanceof File ? name + file.lastModified + file.size : file.id} data-stage={stage}>
            <strong>{name}</strong>
            {stage === 'failed' ? <>
              <p role="alert">{t(`第 ${attempt} 次导入失败`, `Import failed (attempt ${attempt})`)} · {reason}</p>
              <p>{t('可重试此文件，或移除后选择修复的副本。', 'Retry this file, or remove it and choose a repaired copy.')}</p>
              <div className="flex gap-2">
                <button onClick={() => upload([file])}>{t('重试', 'Retry')}</button>
                <button onClick={() => discard(file)}>{t('移除', 'Remove')}</button>
              </div>
            </> : <>
              <span role="status">{labels[stage]}</span>
              <progress className="w-full" max={stages.length + 1} value={stage === 'waiting' ? 0 : stages.indexOf(stage) + 1}
                aria-label={name + ' · ' + labels[stage]} />
            </>}
          </div>
        )})}
        {pasting && (
          <form
            onSubmit={(event) => {
              event.preventDefault()
              save('', 'POST', Object.fromEntries(new FormData(event.currentTarget)))
            }}
          >
            <label>
              {t('资料名称', 'Source name')}
              <input name="name" required maxLength={255} pattern=".*\S.*" />
            </label>
            <label>
              {t('资料正文', 'Source text')}
              <textarea name="text" required rows={5} placeholder={t('空行分隔的段落各计为一页', 'Separate pages with blank lines')} />
            </label>
            <button className="primary">{t('导入文字', 'Import text')}</button>
          </form>
        )}
        {!documents.error &&
          documents.data?.map((doc) => {
            const available = doc.unit_labels.map((_, i) => i + 1).filter(n => !doc.excluded_pages.includes(n) && !doc.scan_pages.includes(n))
            const page = available.includes(selected[doc.id]) ? selected[doc.id] : available[0]
            const paginated = doc.unit_labels[0] === 'Page 1'
            const label = (n: number) => doc.unit_labels[n - 1]
            return <div className="source" key={doc.id} data-document={doc.id} data-stage="ready">
              <button
                className="source-title"
                aria-expanded={editing === doc.id}
                onClick={() => setEditing(editing === doc.id ? '' : doc.id)}
              >
                <strong>{doc.name}</strong>
                {paginated && <span>{t(`共 ${doc.page_count} 页`, `Pages · ${doc.page_count}`)}</span>}
                <ChevronDown aria-hidden />
              </button>
              <p>{t(`就绪 · ${doc.page_count} 个单元 · ${doc.figure_count} 幅插图 · ${doc.indexed_chunks} 个索引块`,
                `Ready · ${doc.page_count} units · ${doc.figure_count} figures · ${doc.indexed_chunks} indexed chunks`)}</p>
              {editing === doc.id && <label>{t('阅读起点', 'Start at')}
                <select value={page} disabled={!page || quizPending}
                  onChange={event => setSelected({ ...selected, [doc.id]: Number(event.target.value) })}>
                  {doc.unit_labels.map((label, i) => <option key={i} value={i + 1} disabled={!available.includes(i + 1)}>{label}</option>)}
                </select>
              </label>}
              {page && !quizPending && <div className="grid grid-cols-2 gap-1">
                <button onClick={() => open(doc.id, page, false)}>{t('进入精读', 'Read')}</button>
                <button onClick={() => open(doc.id, page, true)}>{t('直接测验', 'Start quiz')}</button>
                {!!doc.figure_hashes[page - 1].length && <button className="col-span-2"
                  onClick={() => open(doc.id, page, 'visual')}>{t('识图练习', 'Visual practice')}</button>}
              </div>}
              {doc.scan_pages.length ? (
                <p className="scan">{t(`第 ${doc.scan_pages.join('、')} 页未解析，请展开资料补录扫描页文字。`, `Expand this source to enter text for scanned pages ${doc.scan_pages.join(', ')}.`)}</p>
              ) : (
                <span className="om-badge om-badge-ok self-start">{t('全部已解析', 'Fully parsed')}</span>
              )}
              {doc.excluded_pages.length > 0 && <p>{paginated
                ? t(`已排除第 ${doc.excluded_pages.join('、')} 页`, `Excluded pages · ${doc.excluded_pages.join(', ')}`)
                : t('已排除 ', 'Excluded ') + doc.excluded_pages.map(label).join(', ')}</p>}
              {editing === doc.id && !quizPending &&
                doc.scan_pages.filter(n => !doc.excluded_pages.includes(n)).map((page) => (
                  <ScanPreview key={page + ':' + doc.figure_hashes[page - 1].join(',')}
                    doc={doc} page={page} space={space} save={save} />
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
                  {quizPending ? <p>{t('交卷后可编辑章节和考点。排除资料页会移除相关试题及作答。', 'Edit chapters and topics after submitting. Excluding a page removes related questions and answers.')}</p> : (
                    <>
                      <label>
                        {t('章节草稿', 'Chapter draft')}
                        <input name="chapter" defaultValue={doc.chapter} required maxLength={80} />
                      </label>
                      <label>
                        {t('考点草稿（每行一个）', 'Topic drafts (one per line)')}
                        <textarea name="topics" defaultValue={doc.topics.join('\n')} rows={3} />
                      </label>
                    </>
                  )}
                  <fieldset>
                    <legend>{t('排除页不会出现在检索或引用中', 'Excluded pages are omitted from searches and citations')}</legend>
                    <div className="pages">
                      {Array.from({ length: doc.page_count }, (_, i) => i + 1).map((number) => (
                        <label key={number}>
                          <input
                            type="checkbox"
                            name="excluded"
                            value={number}
                            defaultChecked={doc.excluded_pages.includes(number)}
                          />
                          {paginated ? t(`排除第 ${number} 页`, `Exclude page ${number}`) : t('排除 ', 'Exclude ') + label(number)}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  <button className="primary">{t('保存范围', 'Save scope')}</button>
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
                    setMessage('removed')
                    void refresh(doc.id)
                  }}
                />
              )}
            </div>
          })}
        {!quizPending && !documents.error && !!documents.data?.length && (
          <form
            className="follow-up"
            onSubmit={(event) => {
              event.preventDefault()
              search(String(new FormData(event.currentTarget).get('query')))
            }}
          >
            <label>
              {t('追问资料', 'Search sources')}
              <input
                name="query"
                placeholder={t('例如 rear 指向哪里？', 'Where does rear point?')}
                required
                maxLength={500}
                pattern=".*\S.*"
              />
            </label>
            <button className="primary">
              <Search aria-hidden />
              {t('查原文', 'Search')}
            </button>
          </form>
        )}
      </fieldset>
      {approval && (
        <section className="detail wrap-anywhere" aria-label={t('向量服务外发预览', 'Embedding request preview')}>
          <h3>{t('向量服务外发预览', 'Embedding request preview')}</h3>
          <p>{approval.preview.provider} · {approval.preview.model}</p>
          {approval.preview.passages.map((line, i) => (
            <blockquote key={i} className="whitespace-pre-wrap">{line}</blockquote>
          ))}
          <p>{t('本次授权仅用于计算向量，不包含向对话模型发送资料的权限。', 'Consent covers this embedding request only. It does not authorize sending sources to a chat model.')}</p>
          <button onClick={() => { approval.cancel?.(); setApproval(undefined) }}>{t('取消外发', 'Cancel')}</button>
          <button className="primary" onClick={() => {
            setApproval(undefined)
            approval.confirm()
          }}>{t('仅授权本次请求', 'Allow this request only')}</button>
        </section>
      )}
      {failure && <p role="alert">{failure}</p>}
      <p role="status">{saving ? t('正在保存…', 'Saving…') : searching ? t('正在检索…', 'Searching…')
        : message === 'added' ? t('已导入，请核对学习范围。', 'Imported. Check the study scope.')
        : message === 'saved' ? t('已保存。', 'Saved.')
        : message === 'removed' && t('已删除资料。', 'Source deleted.')}</p>
      {!quizPending && !documents.error &&
        result &&
        result.sources === documents.data &&
        (result.hits.length ? (
          result.hits.map((hit) => (
            <section key={hit.document_id + hit.page} className="detail" aria-label={t('资料原文证据', 'Source citation')}>
              <h3>
                {hit.document} · {locator(t, hit)}
              </h3>
              {/\bmod\b|[=＋+−×÷∑∫]/i.test(hit.passage) ? (
                <mark className="passage-formula" tabIndex={0}>
                  {hit.passage}
                </mark>
              ) : (
                <mark>{hit.passage}</mark>
              )}
              <Figures citation={hit} />
              <details>
                <summary>{t('查看整页', 'View full page')}</summary>
                <p className="whitespace-pre-wrap">{hit.page_text}</p>
              </details>
            </section>
          ))
        ) : (
          <p role="status">{t('当前资料无法确认，请换个关键词或补充原文。', 'No matching evidence. Try a different keyword or add source text.')}</p>
        ))}
    </section>
  )
}
