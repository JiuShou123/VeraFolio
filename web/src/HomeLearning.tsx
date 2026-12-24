import { useQueries } from '@tanstack/react-query'
import { BookOpen, BookText, ClipboardCheck, FileText, FolderClosed, LayoutGrid, Plus, Route } from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from '@tanstack/react-router'
import { request, type SourceDocument, type Space, type Workbench } from './api'
import { useLanguage } from './language'

const icons = { space: BookOpen, mastery: Route, practice: ClipboardCheck, reading: BookText, source: FileText }
type Entry = {
  kind: keyof typeof icons
  space: string
  title: string
  description: string
  source?: string
  count?: number
  progress?: number
}

async function list(space: Space, sources: boolean): Promise<Entry[]> {
  if (sources) {
    const documents = await request<SourceDocument[]>('/' + space.id + '/documents')
    return documents.map(doc => {
      const page = doc.unit_labels.findIndex((_, i) => !doc.excluded_pages.includes(i + 1) && !doc.scan_pages.includes(i + 1)) + 1
      return {
        kind: 'source', space: space.id, title: doc.name, count: doc.page_count,
        description: space.subject + ' · ' + space.chapter,
        source: page ? doc.id + '/pages/' + page : undefined,
      }
    })
  }
  const state = await request<Workbench>('/' + space.id)
  const kind = state.draft || state.practice ? 'practice'
    : state.sprint || state.result ? 'mastery' : state.cards.length ? 'reading' : 'space'
  const summary = state.result?.summary ?? state.personal_summary
  const mastery = summary && Object.values(summary.mastery)
  const progress = mastery?.length ? Math.round(100 * mastery.filter(value => value === 'provisionally_mastered').length / mastery.length) : undefined
  return [{ kind, space: space.id, title: space.chapter, description: space.subject, progress }]
}

export function HomeLearning({ catalog, open, create, sources }: {
  catalog: Space[]; open: (id: string, source?: string) => void; create: () => void; sources: boolean
}) {
  const { t } = useLanguage()
  const navigate = useNavigate()
  const saved = useLocation({ select: location => location.state.catalogView })
  const [query, setQuery] = useState(saved?.query ?? '')
  const [filter, setFilter] = useState(saved?.filter ?? 'all')
  const section = useRef<HTMLElement>(null)
  const restore = useRef(saved?.top)
  async function openEntry(item: Entry) {
    const top = section.current!.closest('main')!.scrollTop
    await navigate({ replace: true, resetScroll: false,
      state: previous => ({ ...previous, catalogView: { query, filter, top } }) })
    open(item.space, item.source)
  }
  const results = useQueries({ queries: catalog.map(space => ({
    queryKey: ['learning', sources, space.id],
    queryFn: () => list(space, sources),
    gcTime: 0,
  })) })
  const pending = results.some(item => item.isPending)
  useLayoutEffect(() => {
    if (pending || restore.current === undefined) return
    section.current!.closest('main')!.scrollTop = restore.current
    restore.current = undefined
  }, [pending])
  const failed = results.some(item => item.isError)
  const entries = results.flatMap(item => item.isSuccess ? item.data : [])
  const term = query.trim().toLowerCase()
  const visible = entries.filter(item => (filter === 'all' || item.kind === filter)
    && (item.title + ' ' + item.description).toLowerCase().includes(term))
  const title = sources ? t('全部资料', 'All sources') : t('全部学习', 'All learning')
  const search = sources ? t('搜索资料', 'Search sources') : t('搜索学习记录', 'Search your learning')
  const labels = {
    all: title, space: t('未开始', 'Not started'), mastery: t('掌握进度', 'Mastery'),
    practice: t('练习', 'Practice'), reading: t('阅读', 'Reading'),
  }
  return <>
    <header className="vf-chat-header vf-catalog-header">
      <span><LayoutGrid aria-hidden/>{title}</span>
      <button onClick={create} aria-haspopup="dialog"><Plus aria-hidden/>{t('创建空间', 'Create space')}</button>
    </header>
    <section ref={section} className="vf-catalog">
      <div className="vf-filters">
        {!sources && <div role="group" aria-label={t('学习分类', 'Learning filters')}>
          {Object.entries(labels).map(([key, name]) =>
            <button key={key} aria-pressed={filter === key} onClick={() => setFilter(key)}>{name}</button>)}
        </div>}
        <input type="search" aria-label={search} placeholder={search} value={query} onChange={event => setQuery(event.target.value)}/>
      </div>
      <h1>{sources ? t('我的资料', 'Your sources') : t('我的学习', 'Your learning')}</h1>
      {failed && <p role="alert">{t('部分空间无法读取，请刷新重试。', 'Some spaces could not be loaded. Refresh to retry.')}</p>}
      {pending && <p role="status">{t('正在读取…', 'Loading…')}</p>}
      {!pending && !failed && !visible.length && <div className="vf-empty">
        {sources ? <FolderClosed aria-hidden/> : <BookOpen aria-hidden/>}
        <p>{entries.length ? t('未找到匹配项', 'No matches') : sources ? t('暂无资料', 'No sources yet') : t('暂无学习空间', 'No spaces yet')}</p>
        {entries.length ? <button onClick={() => { setQuery(''); setFilter('all') }}>{t('重置筛选', 'Clear filters')}</button> :
          <p>{catalog.length ? t('打开学习空间即可导入资料。', 'Open a space to import sources.') : t('创建空间后，即可导入资料。', 'Create a space to import sources.')}</p>}
      </div>}
      <div className="vf-cards">
        {visible.map(item => {
          const Icon = icons[item.kind]
          return <button key={item.space + ':' + (item.source ?? item.title)} onClick={() => openEntry(item)}>
            <span><Icon aria-hidden/></span>
            <span><strong>{item.title}</strong>{item.kind !== 'source' && labels[item.kind] + ' · '}{item.description}</span>
            {item.count !== undefined && <small>{t(item.count + ' 个单元', 'Units · ' + item.count)}</small>}
            {item.progress !== undefined && <span className="vf-progress" aria-label={t('暂时掌握', 'Provisional mastery')}
              style={{ backgroundImage: 'conic-gradient(currentColor ' + item.progress + '%, var(--selected) 0)' }}>
              <span>{item.progress}%</span>
            </span>}
          </button>
        })}
      </div>
    </section>
  </>
}
