import { DomainSettings } from './packs/DomainPack'
import { ArrowLeft, Brain, Check, CircleUserRound, Info, KeyRound, Languages, ListChecks, Palette, RefreshCw, SlidersHorizontal } from 'lucide-react'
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
    localStorage.setItem('openmind.theme', choice)
    window.dispatchEvent(new CustomEvent('openmind:theme', { detail: choice }))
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

function Settings({space, catalog, close}: {space: Workbench; catalog: Space[]; close: () => void}) {
  const { t } = useLanguage()
  const groups = [
    {
      title: t('个人', 'Personal'),
      items: [
        { id: 'general', label: t('通用', 'General'), icon: SlidersHorizontal, title: t('个人中心', 'Profile') },
        { id: 'language', label: t('语言', 'Language'), icon: Languages, title: t('语言偏好', 'Language preferences') },
        { id: 'appearance', label: t('外观', 'Appearance'), icon: Palette, title: t('外观', 'Appearance') },
      ],
    },
    {
      title: t('模型与服务', 'Models and services'),
      items: [
        { id: 'models', label: t('中间件', 'Middleware'), icon: KeyRound, title: t('模型与检索', 'Models and retrieval') },
        { id: 'readiness', label: t('就绪度', 'Readiness'), icon: ListChecks, title: t('服务状态', 'Service status') },
      ],
    },
    {
      title: t('学习空间', 'Space'),
      items: [
        { id: 'memory', label: t('记忆与技能', 'Memory and skills'), icon: Brain, title: t('学习记忆与技能', 'Learning memory and skills') },
        { id: 'sync', label: t('同步', 'Sync'), icon: RefreshCw, title: t('同步与连接', 'Sync and connections') },
        { id: 'about', label: t('关于', 'About'), icon: Info, title: t('关于知隅', 'About VeraFolio') },
      ],
    },
  ]
  const [current, setCurrent] = useState('general')
  const heading = useRef<HTMLHeadingElement>(null)
  const active = groups.flatMap(group => group.items).find(item => item.id === current)!
  function select(id: string) {
    flushSync(() => setCurrent(id))
    heading.current!.focus({ preventScroll: true })
    heading.current!.parentElement!.scrollTop = 0
  }

  return <section id="om-settings" data-page={current} aria-label={t('个人设置', 'Personal settings')}>
    <nav aria-label={t('设置分类', 'Settings categories')}>
      <button autoFocus aria-label={t('关闭设置', 'Close settings')} onClick={close}>
        <ArrowLeft aria-hidden/><span>{t('返回工作台', 'Back to study')}</span>
      </button>
      <div className="om-categories">
        {groups.map(group => <div key={group.title}>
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
        <p>{t('个人资料与语言偏好仅保存在此设备。', 'Profile and language preferences stay on this device.')}</p>
        <div className="om-preferences">
          <label>{t('显示名称', 'Display name')}
            <input maxLength={48} defaultValue={localStorage.getItem('openmind:name') ?? ''}
              onChange={event => localStorage.setItem('openmind:name', event.target.value)} />
          </label>
          <label>{t('学习目标', 'Study goal')}
            <input maxLength={160} defaultValue={localStorage.getItem('openmind:goal') ?? ''}
              onChange={event => localStorage.setItem('openmind:goal', event.target.value)} />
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
      <CircleUserRound aria-hidden />
    </button>
  )
  const drawer = opener && <Settings space={space} catalog={catalog} close={close} />
  return { trigger, drawer }
}
