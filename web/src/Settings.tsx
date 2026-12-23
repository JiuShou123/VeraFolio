import { DomainSettings } from './packs/DomainPack'
import { CircleUserRound, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { Workbench, Space } from './api'
import { MemoryEditor } from './LearnerMemory'
import { server } from './storage'
import { HubSync } from './HubSync'
import { Connection } from './Connection'
import { LanguageControls, useLanguage } from './language'
import { MiddlewareSettings } from './Middleware'
import './settings.css'

export function useSettings(space: Workbench, catalog:Space[]) {
  const { t } = useLanguage()
  const [opener, setOpener] = useState<HTMLButtonElement>()
  function close() {
    setOpener(undefined)
    opener!.focus()
  }
  useEffect(() => {
    if (!opener) return
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape') close()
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
  const drawer = opener && (
    <section id="om-settings" aria-label={t('个人设置', 'Personal settings')}>
      <div className="om-settings-body">
        <div>
          <div className="om-section-header">
            <h2>{t('个人设置', 'Personal settings')}</h2>
            <button autoFocus aria-label={t('关闭设置', 'Close settings')} onClick={close}><X aria-hidden /></button>
          </div>
          <div className="om-preferences">
            <label>{t('显示名称', 'Display name')}
              <input maxLength={48} defaultValue={localStorage.getItem('openmind:name') ?? ''}
                onChange={event => localStorage.setItem('openmind:name', event.target.value)} />
            </label>
            <label>{t('学习目标', 'Study goal')}
              <input maxLength={160} defaultValue={localStorage.getItem('openmind:goal') ?? ''}
                onChange={event => localStorage.setItem('openmind:goal', event.target.value)} />
            </label>
            <LanguageControls />
          </div>
          <p className="om-muted-note">{t('个人资料与语言偏好仅保存在此设备。', 'Profile and language preferences stay on this device.')}</p>
          <details>
            <summary>{t('同步', 'Sync')}</summary>
            <HubSync catalog={catalog} />
            <p>{t('切换服务器会打开独立的学习空间，本机资料保留在此设备。', 'Switching servers opens separate spaces. Local materials stay on this device.')}</p>
            <Connection open />
          </details>
          <details>
            <summary>{t('记忆与技能', 'Memory and skills')}</summary>
            <p>{space.subject} · {space.chapter}</p>
            {!server && <MemoryEditor space={space} />}
            <DomainSettings space={space} />
            <p>{t('本空间的掌握记录见掌握账本。', 'See the mastery ledger for learning evidence from this space.')}</p>
          </details>
          <details>
            <summary>{t('关于', 'About')}</summary>
            <figure className="om-about">
              <img src="/brand/color-full.svg" alt="VeraFolio · 知隅" width="334" height="77" />
              <figcaption><span lang="zh-CN">举一隅而以三隅反</span> · <span lang="en">Evidence-grounded adaptive study workbench</span></figcaption>
            </figure>
          </details>
        </div>
        <div>
          <MiddlewareSettings space={space.id} />
        </div>
      </div>
    </section>
  )
  return { trigger, drawer }
}
