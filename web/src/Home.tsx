import { useLocation, useNavigate } from '@tanstack/react-router'
import { ArrowDownUp, ArrowUpDown, Circle, Plus, BookOpen, ChevronsLeft, ChevronsRight, FilePlus2, FolderClosed, House, Menu, MessageCircle, Search, SlidersHorizontal, SquarePen, X } from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import type { Space } from './api'
import { useHomeChat } from './HomeChat'
import { HomeLearning } from './HomeLearning'
import { useLanguage } from './language'
import { useSettings } from './Settings'
import './Home.css'

type HomePage = 'home' | 'learn' | 'sources'
declare module '@tanstack/react-router' {
  interface HistoryState {
    homePage?: HomePage
    catalogView?: { query: string; filter: string; top: number }
  }
}

export function Brand() {
  const { ui } = useLanguage()
  return <div className="om-brand">
    <img src="/brand/color-logo.svg" alt="" width="32" height="32" />
    <span className="om-word">
      <img src="/brand/topbar-word.svg" alt="VeraFolio" width="90" height="29" />
      <img src="/brand/dark-word.svg" alt="VeraFolio" width="120" height="29" />
    </span>
    {ui === 'zh-CN' && <span>知隅</span>}
  </div>
}

export function Home({ catalog, open, form, desktop }: {
  catalog: Space[]; open: (id: string, source?: string) => void; form: ReactNode; desktop: boolean
}) {
  const { t, ui } = useLanguage()
  const settings = useSettings(catalog)
  const chat = useHomeChat({ configure: settings.configure })
  const navigate = useNavigate()
  const page = useLocation({ select: location => location.state.homePage ?? 'home' })
  const [sidebar, setSidebar] = useState(desktop)
  const [filter, setFilter] = useState<string>()
  const searchButton = useRef<HTMLButtonElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const create = () => dialog.current!.showModal()
  const session = chat.sessions.find(item => item.id === chat.active)
  const [reverse, setReverse] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const search = t('搜索空间和对话', 'Search spaces and conversations')
  const term = filter?.trim().toLowerCase()
  const spaces = catalog.map(({ id, chapter, subject }) => ({ id, title: subject + ' · ' + chapter }))
    .filter(item => !term || item.title.toLowerCase().includes(term))
  const recent = sessionStorage.getItem('vf-recent-spaces')?.split(',') ?? []
  const rank = (id: string) => recent.includes(id) ? recent.indexOf(id) : recent.length
  spaces.sort((a,b) => rank(a.id) - rank(b.id))
  const matches = chat.sessions.filter(item => !term || item.title.toLowerCase().includes(term)
    || item.messages.some(message => message.content.toLowerCase().includes(term)))
  if (reverse) matches.reverse()
  function closeSearch() {
    setFilter(undefined)
    searchButton.current?.focus()
  }
  const [hour] = useState(() => new Date().getHours())
  const greeting = hour < 5 || hour >= 22 ? t('夜深了。', 'It’s late today.')
    : hour < 12 ? t('早上好。', 'Good morning.')
    : hour < 17 ? t('下午好。', 'Good afternoon.') : t('晚上好。', 'Good evening.')
  const tabs = [
    ['home', House, t('首页', 'Home')],
    ['learn', BookOpen, t('学习', 'Learning')],
    ['sources', FolderClosed, t('资料', 'Sources')],
  ] as const

  function visit(next: typeof page) {
    if (next !== page) void navigate({ to: '/', state: { homePage: next } })
    if (!desktop) setSidebar(false)
  }
  function select(id: string | null) {
    chat.select(id)
    visit('home')
  }

  const add = <button onClick={create} aria-haspopup="dialog"><FilePlus2 aria-hidden/>{t('新建空间', 'New space')}</button>
  const toggle = <button aria-label={sidebar ? t('折叠侧栏', 'Collapse sidebar') : t('展开侧栏', 'Expand sidebar')}
    aria-expanded={sidebar} aria-controls="home-sidebar" onClick={() => { if (sidebar) setFilter(undefined); setSidebar(!sidebar) }}>
    {sidebar ? <ChevronsLeft aria-hidden/> : desktop ? <ChevronsRight aria-hidden/> : <Menu aria-hidden/>}
  </button>

  return <>
    {settings.drawer}
    <div className="vf-home" hidden={!!settings.drawer}>
      {sidebar && <aside id="home-sidebar" aria-label={t('工作台', 'Workspace')}>
        <div className="vf-home-bar">
          <Brand/>
          <button ref={searchButton} aria-label={search} aria-expanded={filter !== undefined}
            onClick={() => filter === undefined ? setFilter('') : closeSearch()}><Search aria-hidden/></button>
          {toggle}
        </div>
        <nav className="vf-shelves" aria-label={t('导航', 'Navigation')}>
          {tabs.map(([id, Icon, name]) => <button key={id} aria-label={name} title={name}
            aria-current={page === id ? 'page' : undefined} onClick={() => visit(id)}>
            <Icon aria-hidden/>{page === id && name}
          </button>)}
        </nav>
        {filter !== undefined && <div className="vf-sidebar-search" role="search">
          <input autoFocus type="search" value={filter} aria-label={search} placeholder={search}
            onKeyDown={event => {
              if (event.nativeEvent.isComposing) return
              if (event.key === 'Escape') { event.preventDefault(); closeSearch() }
              if (event.key === 'Enter' && matches.length + spaces.length === 1)
                matches.length ? select(matches[0].id) : open(spaces[0].id)
            }} onChange={event => setFilter(event.target.value)} />
          <button aria-label={t('关闭搜索', 'Close search')} onClick={closeSearch}><X aria-hidden/></button>
        </div>}
        <div className="vf-home-links">
          <button aria-current={page === 'home' && !session ? 'page' : undefined} onClick={() => visit('home')}>
            <MessageCircle aria-hidden/>{t('对话', 'Chat')}
          </button>
          <h2><span>{t('学习空间','Study spaces')}</span>
            <button className="vf-sort" onClick={create} aria-haspopup="dialog" aria-label={t('新建空间','New space')}>
              <Plus aria-hidden/>{t('新建','New')}
            </button>
          </h2>
          {spaces.slice(0, expanded || term ? spaces.length : 3).map(item =>
            <button key={item.id} onClick={() => open(item.id)}>
              <BookOpen aria-hidden/><span className="vf-entry-title">{item.title}</span>
            </button>)}
          {!term && spaces.length > 3 && <button className="vf-more" aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}>{expanded ? t('收起','Show less') : t('展开更多','Show more')}</button>}
          {!term && !spaces.length && <p>{t('暂无学习空间','No spaces yet')}</p>}
          <h2>
            {t('历史对话', 'Conversations')} <span>{matches.length}</span>
            <button className="vf-sort" aria-label={t('反向排序', 'Reverse order')} aria-pressed={reverse} onClick={() => setReverse(!reverse)}>
              {reverse ? <ArrowDownUp aria-hidden/> : <ArrowUpDown aria-hidden/>}
            </button>
          </h2>
          {matches.map(item => <button key={'chat-' + item.id} aria-label={item.title} aria-current={page === 'home' && item.id === chat.active ? 'page' : undefined}
            onClick={() => select(item.id)}>
            <Circle aria-hidden style={{ width: 7, height: 7 }}/>
            <span className="vf-entry-title">{item.title}</span>
            {item.updated !== undefined && <time dateTime={new Date(item.updated).toISOString()}>{new Date(item.updated).toLocaleDateString(ui, { month: 'short', day: 'numeric' })}</time>}
          </button>)}
          {!matches.length && !term && <p>{t('暂无对话', 'No conversations yet')}</p>}
          {term && !spaces.length && !matches.length && <p>{t('未找到匹配项','No matches')}</p>}
        </div>
        <footer>
          {settings.trigger}
          <button className="vf-new-chat" onClick={() => select(null)}><SquarePen aria-hidden/>{t('新对话', 'New conversation')}</button>
        </footer>
      </aside>}
      {(desktop || !sidebar) && <main>
        {!sidebar && <div className="vf-home-bar">{toggle}<Brand/>{page === 'home' && add}</div>}
        {page === 'home' ? <>
          <header className="vf-chat-header">
            <span><MessageCircle aria-hidden/>{t('对话', 'Chat')}</span>
            <span className="truncate" title={session?.title}>{session?.title ?? t('新对话', 'New chat')}</span>
            <button aria-label={t('模型设置', 'Model settings')} onClick={settings.configure}><SlidersHorizontal aria-hidden/></button>
            <button aria-label={t('开始新对话', 'Start new chat')} onClick={() => select(null)}><SquarePen aria-hidden/></button>
          </header>
          <div className="vf-chat-area">
            {chat.active || chat.conversation ? <div className="vf-history">{chat.conversation}</div> :
              <h1><img src="/brand/black-logo.svg" alt="" width="40" height="40" />{greeting}</h1>}
            <div className="vf-composer">{chat.composer}</div>
          </div>
        </> : <HomeLearning key={page} catalog={catalog} open={open} create={create} sources={page === 'sources'}/>}
      </main>}
      <dialog ref={dialog} className="om-import-dialog vf-create" aria-labelledby="vf-create-title">
        <header>
          <h2 id="vf-create-title">{t('新建学习空间', 'Create a space')}</h2>
          <button aria-label={t('取消新建', 'Cancel creation')} onClick={() => dialog.current!.close()}><X aria-hidden/></button>
        </header>
        {form}
      </dialog>
    </div>
  </>
}
