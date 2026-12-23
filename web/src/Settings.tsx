import { preferenceKey } from './persistence'
import { DomainSettings } from './packs/DomainPack'
import { ArrowLeft, Brain, Check, CircleUserRound, Info, KeyRound, Languages, ListChecks, Palette, RefreshCw, Search, SlidersHorizontal } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import type { Workbench, Space } from './api'
import { MemoryEditor } from './LearnerMemory'
import { server } from './storage'
import { HubSync } from './HubSync'
import { Connection } from './Connection'
import { LanguageControls, useLanguage } from './language'
import { MiddlewareSettings } from './Middleware'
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
    <p>{t('选择适合当前环境的阅读配色。更改立即生效，仅保存在此设备。', 'Choose a reading palette. Changes apply immediately on this device.')}</p>
    <h2>{t('主题', 'Theme')}</h2>
    <div className="om-themes">
      {[
        ['light', t('浅色', 'Light')],
        ['dark', t('深色', 'Dark')],
        ['system', t('跟随系统', 'System')],
      ].map(([choice, label]) => (
        <button key={choice} type="button" aria-pressed={theme === choice} onClick={() => choose(choice)}>
          <svg viewBox="0 0 240 144" className="om-thumbnail" aria-hidden>
            {(choice === 'system' ? ['light', 'dark'] : [choice]).map((mode, index) =>
              <g key={mode} className={mode} clipPath={index ? 'inset(0 0 0 50%)' : undefined}>
                <rect width="240" height="144" fill="var(--paper)"/>
                <rect width="64" height="144" fill="var(--panel)"/>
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
    <p>{t('选择「跟随系统」后，工作台会随设备在浅色和深色之间切换。', 'System switches between light and dark when your device does.')}</p>
  </>
}

function Avatar({name}: {name: string}) {
  const initial = Array.from(name.trim())[0]
  return initial ? <span className="om-initial" aria-hidden>{initial.toUpperCase()}</span> : <CircleUserRound aria-hidden/>
}

function Settings({space, catalog, close, name, setName}: {
  space: Workbench; catalog: Space[]; close: () => void; name: string; setName: (name: string) => void
}) {
  const { t } = useLanguage()
  const [goal, setGoal] = useState(() => localStorage.getItem(preferenceKey('goal')) ?? '')
  const groups = [
    {
      title: t('个人', 'Personal'),
      items: [
        { id: 'general', terms: '显示名称 姓名 学习目标 name study goal avatar 头像',
          label: t('通用', 'General'), icon: SlidersHorizontal, title: t('个人中心', 'Profile') },
        { id: 'language', terms: '界面语言 模型输出语言 interface language model output language',
          label: t('语言', 'Language'), icon: Languages, title: t('语言偏好', 'Language preferences') },
        { id: 'appearance', terms: '主题 浅色 深色 跟随系统 theme light dark system',
          label: t('外观', 'Appearance'), icon: Palette, title: t('外观', 'Appearance') },
      ],
    },
    {
      title: t('模型与服务', 'Models and services'),
      items: [
        { id: 'models', terms: '服务地址 密钥 主模型 任务模型 嵌入模型 向量数据库 向量提供方 检索索引 provider URL API key main model task model embedding model search index vector database qdrant',
          label: t('中间件', 'Middleware'), icon: KeyRound, title: t('模型与检索', 'Models and retrieval') },
        { id: 'readiness', terms: '能力就绪矩阵 阅读与解析 AI 辅导 图像提取 沙箱核验 编译 readiness capability sandbox vision OCR docker',
          label: t('就绪度', 'Readiness'), icon: ListChecks, title: t('服务状态', 'Service status') },
      ],
    },
    {
      title: t('学习空间', 'Space'),
      items: [
        { id: 'memory', terms: '学科包 简报 学习档案 domain pack learnerprofile.md skill.md',
          label: t('记忆与技能', 'Memory and skills'), icon: Brain, title: t('学习记忆与技能', 'Learning memory and skills') },
        { id: 'sync', terms: '导出 导入 服务器地址 同步中心地址 归档 备份 令牌 archive import export server url hub token webdav s3 fastapi',
          label: t('同步', 'Sync'), icon: RefreshCw, title: t('同步与连接', 'Sync and connections') },
        { id: 'about', terms: 'VeraFolio 知隅',
          label: t('关于', 'About'), icon: Info, title: t('关于知隅', 'About VeraFolio') },
      ],
    },
  ]
  const [current, setCurrent] = useState('general')
  const [search, setSearch] = useState('')
  const term = search.trim().toLowerCase()
  const results = groups.map(group => ({
    ...group,
    items: group.items.filter(item =>
      [item.label, item.title, item.terms].some(text => text.toLowerCase().includes(term))),
  })).filter(group => group.items.length)
  const heading = useRef<HTMLHeadingElement>(null)
  const active = groups.flatMap(group => group.items).find(item => item.id === current)!
  function select(id: string) {
    flushSync(() => {
      setSearch('')
      setCurrent(id)
    })
    const body = heading.current!.parentElement!
    body.scrollTop = 0
    const match = term && Array.from(body.querySelectorAll('label')).find(label =>
      label.getClientRects().length && label.innerText.toLowerCase().includes(term))
    if (match && match.control) match.control.focus()
    else heading.current!.focus({ preventScroll: true })
  }

  return <section id="om-settings" data-page={current} aria-label={t('个人设置', 'Personal settings')}>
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
      {current === 'general' && <>
        <p>{t('个人资料与语言偏好自动保存在此设备。', 'Your changes save automatically on this device.')}</p>
        <div className="om-profile">
          <Avatar name={name}/>
          <div>
            <strong>{name.trim() || t('学习者', 'Learner')}</strong>
            <p>{goal.trim() || t('写下这周想完成的学习目标。', 'What would you like to study this week?')}</p>
          </div>
        </div>
        <div className="om-preferences">
          <label>{t('显示名称', 'Display name')}
            <input maxLength={48} value={name} onChange={event => {
              localStorage.setItem(preferenceKey('name'), event.target.value)
              setName(event.target.value)
            }}/>
          </label>
          <label>{t('学习目标', 'Study goal')}
            <input maxLength={160} value={goal} onChange={event => {
              localStorage.setItem(preferenceKey('goal'), event.target.value)
              setGoal(event.target.value)
            }}/>
          </label>
        </div>
      </>}
      <div hidden={current !== 'general' && current !== 'language'}>
        {current === 'general' && <h2>{t('语言偏好', 'Language preferences')}</h2>}
        <div className="om-preferences"><LanguageControls /></div>
      </div>
      {current === 'appearance' && <Appearance />}
      <div hidden={!['general', 'models', 'readiness'].includes(current)}>
        <MiddlewareSettings space={space.id} modelsVisible={current === 'models'} />
      </div>
      <div hidden={current !== 'sync'}>
        <HubSync catalog={catalog} />
        <p>{t('切换服务器会打开独立的学习空间，本机资料保留在此设备。', 'Switching servers opens separate spaces. Local materials stay on this device.')}</p>
        <Connection open />
      </div>
      <div hidden={current !== 'memory'}>
        <p>{space.subject} · {space.chapter}</p>
        {!server && <MemoryEditor space={space} />}
        <DomainSettings space={space} />
        <p>{t('本空间的掌握记录见掌握账本。', 'See the mastery ledger for learning evidence from this space.')}</p>
      </div>
      {current === 'about' && <figure className="om-about">
        <img src="/brand/color-full.svg" alt="VeraFolio · 知隅" width="334" height="77" />
        <img src="/brand/dark-full.svg" alt="VeraFolio · 知隅" width="334" height="77" />
        <figcaption><span lang="zh-CN">举一隅而以三隅反</span> · <span lang="en">Evidence-grounded adaptive study workbench</span></figcaption>
      </figure>}
    </div>
  </section>
}

export function useSettings(space: Workbench, catalog:Space[]) {
  const { t } = useLanguage()
  const [name, setName] = useState(() => localStorage.getItem(preferenceKey('name')) ?? '')
  const [opener, setOpener] = useState<HTMLButtonElement>()
  function close() {
    flushSync(() => setOpener(undefined))
    opener!.focus()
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
    <button type="button" className="om-avatar" aria-label={t('设置', 'Settings')}
      aria-expanded={!!opener} aria-controls="om-settings"
      onClick={event => opener ? close() : setOpener(event.currentTarget)}>
      <Avatar name={name}/>
    </button>
  )
  const drawer = opener && <Settings space={space} catalog={catalog} close={close} name={name} setName={setName} />
  return { trigger, drawer }
}
