import { preferenceKey } from './persistence'
import { DomainSettings } from './packs/DomainPack'
import { ArrowLeft, Brain, Check, CircleUserRound, Database, Info, KeyRound, ListChecks, Palette, RefreshCw, Search, SlidersHorizontal } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import type { Workbench, Space } from './api'
import { ClearMemory, MemoryEditor } from './LearnerMemory'
import { Remove } from './Materials'
import { removeDrafts, server } from './storage'
import { HubSync } from './HubSync'
import { Connection } from './Connection'
import { lessonText } from './lessonText'
import { LanguageControls, useLanguage } from './language'
import { MiddlewareSettings } from './Middleware'
import { providerPresets, setupGuide } from './providerPresets'
import { version } from '../package.json'
import { UpdateControls } from './Updates'
import './settings.css'

function Appearance() {
  const { t } = useLanguage()
  const [theme, setTheme] = useState(document.documentElement.dataset.themeChoice)
  function choose(choice: string) {
    localStorage.setItem('verafolio.theme', choice)
    window.dispatchEvent(new CustomEvent('verafolio:theme', { detail: choice }))
    setTheme(choice)
  }
  return <>
    <div className="om-themes" role="group" aria-label={t('主题', 'Theme')}>
      {[
        ['light', t('浅色', 'Light')],
        ['dark', t('深色', 'Dark')],
        ['system', t('跟随系统', 'System')],
        ['cream', t('奶油', 'Cream')],
        ['snow', t('雪白', 'Snow')],
        ['glass', t('玻璃', 'Glass')],
      ].map(([choice, label]) => (
        <button key={choice} type="button" aria-pressed={theme === choice} onClick={() => choose(choice)}>
          <svg viewBox="0 0 240 144" className="om-thumbnail" aria-hidden>
            {(choice === 'system' ? ['light', 'dark'] : [choice]).map((mode, index) =>
              <g key={mode} className={mode} clipPath={index ? 'inset(0 0 0 50%)' : undefined}>
                <rect width="240" height="144" fill="var(--paper)"/>
                <rect width="64" height="144" fill="var(--panel)"/>
                <rect x="74" y="16" width="152" height="114" rx="7" fill="var(--bg-surface)" stroke="var(--border)"/>
                <rect x="7" y="40" width="50" height="16" rx="5" fill="var(--paper)"/>
                <path d="M14 24h36 M14 71h32 M14 86h36 M14 101h27 M82 54h134 M82 68h112 M82 82h122"
                  fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" opacity=".4"/>
                <path d="M14 48h27 M82 33h72" stroke="currentColor" strokeWidth="5" strokeLinecap="round"/>
                <rect x="80" y="104" width="34" height="15" rx="4" fill="var(--action)"/>
                <circle cx="54" cy="48" r="2.5" fill="var(--action)"/>
              </g>
            )}
          </svg>
          <span>{label}{theme === choice && <Check aria-hidden/>}</span>
        </button>
      ))}
    </div>
    <p>{t('外观仅保存在此设备。跟随系统会自动切换浅色和深色。', 'Saved on this device. System follows your device’s light or dark mode.')}</p>
  </>
}

function Avatar({name}: {name: string}) {
  const initial = Array.from(name.trim())[0]
  return initial ? <span className="om-initial" aria-hidden>{initial.toUpperCase()}</span> : <CircleUserRound aria-hidden/>
}

type StudySettings = { space: Workbench; refreshHistory: () => Promise<void> }

function Settings({study, catalog, close, name, setName, initial}: {
  study?: StudySettings; catalog: Space[]; close: () => void; name: string; setName: (name: string) => void; initial: string
}) {
  const space = study?.space
  const { t, ui } = useLanguage()
  const [goal, setGoal] = useState(() => localStorage.getItem(preferenceKey('goal')) ?? '')
  const groups = [
    {
      title: t('个人', 'Personal'),
      items: [
        { id: 'general', terms: '显示名称 姓名 学习目标 name study goal avatar 头像 界面语言 模型输出语言 interface language model output language',
          label: t('通用', 'General'), icon: SlidersHorizontal, title: t('通用设置', 'General preferences') },
        { id: 'appearance', terms: '主题 浅色 深色 跟随系统 奶油 雪白 玻璃 theme light dark system cream snow glass',
          label: t('外观', 'Appearance'), icon: Palette, title: t('外观', 'Appearance') },
      ],
    },
    {
      title: t('模型与服务', 'Models and services'),
      items: [
        { id: 'models', terms: '中间件 middleware 备用模型 重试 推理耗尽额度时 本机用量 backup model recovery reasoning device usage tokens 服务地址 服务厂商 联网搜索 百炼 API 密钥 主模型 任务模型 嵌入模型 向量数据库 向量提供方 检索索引 provider URL API key main model task model embedding model search index vector database qdrant web search ' + providerPresets.flatMap(p => [p.zh, p.en, p.url, p.model]).join(' '),
          label: t('模型与检索', 'Models and retrieval'), icon: KeyRound, title: t('模型设置', 'Model settings') },
        { id: 'readiness', terms: '能力就绪矩阵 阅读与解析 AI 辅导 图像提取 沙箱核验 编译 复习播客 同步状态 readiness capability sandbox vision OCR docker podcast FFmpeg',
          label: t('就绪度', 'Readiness'), icon: ListChecks, title: t('服务状态', 'Service status') },
      ],
    },
    {
      title: study ? t('空间与应用', 'Space and app') : t('应用', 'App'),
      items: [
        { id: 'memory', terms: '学科包 督学简报 学习档案 记忆图谱 domain pack study briefs learner profile memory graph learnerprofile.md skill.md',
          label: t('记忆与技能', 'Memory and skills'), icon: Brain, title: t('学习记忆与技能', 'Learning memory and skills') },
        { id: 'sync', terms: '导出所选空间 导入归档 离线归档 连接设置 服务器地址 同步中心地址 备份 访问令牌 同步令牌 存储地址 存储类型 用户名 应用密码 坚果云 Jianguoyun Nextcloud R2 Cloudflare WebDAV / S3 offline archive import archive export selected spaces connection settings server url sync hub url sync token access token storage url username password fastapi',
          label: t('同步', 'Sync'), icon: RefreshCw, title: t('同步与连接', 'Sync and connections') },
        { id: 'data', terms: '危险操作 清空学习记录 清除此空间记忆 清除全部记忆 删除当前空间 delete space clear history clear space memory clear all memory danger',
          label: t('数据管理', 'Manage data'), icon: Database, title: t('数据管理', 'Data management') },
        { id: 'about', terms: 'VeraFolio 知隅 版本号 检查更新 下载并安装 version check for updates GitHub ' + version,
          label: t('关于', 'About'), icon: Info, title: t('关于知隅', 'About VeraFolio') },
      ],
    },
  ]
  const [current, setCurrent] = useState(initial)
  const [search, setSearch] = useState('')
  const term = search.trim().toLowerCase()
  const results = groups.map(group => ({
    ...group,
    items: group.items.filter(item =>
      (study || (item.id !== 'memory' && item.id !== 'data')) &&
      [item.label, item.title, item.terms].some(text => text.toLowerCase().includes(term))),
  })).filter(group => group.items.length)
  const heading = useRef<HTMLHeadingElement>(null)
  const sync = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const container = sync.current!
    function reveal(event: Event) {
      const panel = event.target as HTMLDetailsElement
      if (panel.open && !panel.querySelector(':focus:not(summary)')) panel.scrollIntoView({ block: 'start' })
    }
    container.addEventListener('toggle', reveal, true)
    return () => container.removeEventListener('toggle', reveal, true)
  }, [])
  const active = groups.flatMap(group => group.items).find(item => item.id === current)!
  function select(id: string, field = term) {
    flushSync(() => {
      setSearch('')
      setCurrent(id)
    })
    const body = heading.current!.parentElement!
    body.scrollTop = 0
    const match = field && Array.from(body.querySelectorAll<HTMLElement>('label, summary, button')).find(item =>
      !item.closest('[hidden]') && item.textContent.toLowerCase().includes(field.toLowerCase()))
    if (match) {
      const section = match.closest('details')
      if (section) section.open = true
      const target = match instanceof HTMLLabelElement ? match.control : match
      target?.focus()
    } else heading.current!.focus({ preventScroll: true })
  }

  return <section id="om-settings" aria-label={t('个人设置', 'Personal settings')}>
    <nav aria-label={t('设置分类', 'Settings categories')} onKeyDown={event => {
      if (event.key === 'Escape' && search && !event.nativeEvent.isComposing) {
        event.preventDefault()
        setSearch('')
      }
    }}>
      <button autoFocus aria-label={t('关闭设置', 'Close settings')} onClick={close}>
        <ArrowLeft aria-hidden/><span>{t('返回工作台', 'Back to study')}</span>
      </button>
      <label className="om-settings-search">
        <Search aria-hidden/>
        <input type="search" aria-label={t('搜索设置', 'Search settings')} placeholder={t('搜索设置', 'Search settings')}
          value={search} onChange={event => setSearch(event.target.value)} onKeyDown={event => {
            if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
            event.preventDefault()
            if (results.length) select(results[0].items[0].id)
          }}/>
      </label>
      <div className="om-categories">
        {!results.length && <p role="status">{t('未找到匹配的设置', 'No matching settings')}</p>}
        {results.map(group => <div key={group.title}>
          <h2>{group.title}</h2>
          {group.items.map(({id, label, icon: Icon}) => (
            <button key={id} aria-current={current === id ? 'page' : undefined} onClick={() => select(id)}>
              <Icon aria-hidden/>{label}
            </button>
          ))}
        </div>)}
      </div>
    </nav>
    <div className="om-settings-body">
      <h1 tabIndex={-1} ref={heading}>{active.title}</h1>
      <div hidden={current !== 'general'}>
        <h2>{t('个人资料', 'Profile')}</h2>
        <div className="om-setting-rows">
          <label>{t('显示名称', 'Display name')}
            <input maxLength={48} value={name} onChange={event => {
              localStorage.setItem(preferenceKey('name'), event.target.value)
              setName(event.target.value)
            }}/>
          </label>
          <label>{t('学习目标', 'Study goal')}
            <textarea rows={2} maxLength={160} value={goal} onChange={event => {
              localStorage.setItem(preferenceKey('goal'), event.target.value)
              setGoal(event.target.value)
            }}/>
          </label>
        </div>
        <h2>{t('语言偏好', 'Language preferences')}</h2>
        <div className="om-setting-rows"><LanguageControls /></div>
        <p>{t('更改自动保存在此设备。', 'Changes save automatically on this device.')}</p>
      </div>
      {current === 'appearance' && <Appearance />}
      <div hidden={!['general', 'models', 'readiness'].includes(current)}>
        <MiddlewareSettings space={space?.id} page={current} openSettings={select} />
      </div>
      <div ref={sync} className="om-sync" hidden={current !== 'sync'}>
        <HubSync catalog={catalog} />
        <Connection open={!!server} sync />
        <a className="om-setup-guide" target="_blank" rel="noreferrer"
          href="https://github.com/Koala-No/VeraFolio/blob/main/docs/sync-setup.md">
          {t('查看同步配置指南', 'Sync setup guide')}
        </a>
      </div>
      {space && <div hidden={current !== 'memory'}>
        <p>{space.subject} · {lessonText(space.id, ui)(space.chapter)}</p>
        {!server && <MemoryEditor space={space} />}
        <DomainSettings space={space} />
      </div>}
      {space && study && current === 'data' && <div className="om-manage-data">
        <p>{space.subject} · {space.chapter}</p>
        <h2>{t('危险操作', 'Danger zone')}</h2>
        {!server && <ClearMemory key={space.id} space={space} />}
        <Remove type="学习记录" name={space.subject + ' · ' + space.chapter}
          path={'/' + space.id + '/history'} onRemoved={study.refreshHistory} />
        <Remove type="空间" name={space.subject + ' · ' + space.chapter}
          path={'/' + space.id} onRemoved={async () => {
            try {
              await removeDrafts(id => id === space.id)
            } finally {
              window.location.replace('/')
            }
          }} />
      </div>}
      {current === 'about' && <figure className="om-about">
        <img src="/brand/color-full.svg" alt="VeraFolio · 知隅" width="334" height="77" />
        <img src="/brand/dark-full.svg" alt="VeraFolio · 知隅" width="334" height="77" />
        <figcaption>{t('举一隅而以三隅反', 'Adaptive study with your own materials')}</figcaption>
        <p>{t('版本', 'Version')} {version}</p>
        <UpdateControls about />
        <a className="om-setup-guide" href={setupGuide} target="_blank" rel="noreferrer">
          {t('在 GitHub 查看设置指南', 'Setup guide on GitHub')}
        </a>
      </figure>}
    </div>
  </section>
}

export function useSettings(catalog: Space[], study?: StudySettings) {
  const { t } = useLanguage()
  const [name, setName] = useState(() => localStorage.getItem(preferenceKey('name')) ?? '')
  const [opener, setOpener] = useState<{ element: HTMLElement; page: string }>()
  function close() {
    flushSync(() => setOpener(undefined))
    opener!.element.focus()
  }
  useEffect(() => {
    if (!opener) return
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape' && !event.defaultPrevented && !event.isComposing) close()
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [opener])
  const trigger = (
    <button type="button" className="om-avatar" title={t('设置', 'Settings')} aria-label={t('设置', 'Settings')}
      aria-expanded={!!opener} aria-controls="om-settings"
      onClick={event => opener ? close() : setOpener({ element: event.currentTarget, page: 'general' })}>
      <Avatar name={name}/>{t('设置', 'Settings')}
    </button>
  )
  const drawer = opener && <Settings initial={opener.page} study={study} catalog={catalog} close={close} name={name} setName={setName} />
  function configure() {
    setOpener({ element: document.activeElement as HTMLElement, page: 'models' })
  }
  return { trigger, drawer, configure }
}
