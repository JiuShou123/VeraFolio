import { server } from './storage'
import { createContext, useContext } from 'react'
import { createPortal } from 'react-dom'

import { useLanguage, type Translate } from './language'

export type SaveStatus = 'restoring' | 'saving' | 'saved' | 'select' | { local: boolean; reason?: 'network' | 'access' }

export function saveMessage(t: Translate, status: SaveStatus) {
  if (status === 'restoring') return t('正在恢复…', 'Restoring…')
  if (status === 'saving') return t('正在保存…', 'Saving…')
  if (status === 'saved') return t('已保存', 'Saved')
  if (status === 'select') return t('请选择答案', 'Choose an answer')
  if (!status.local) return t('尚未保存，本机存储不可用。请保留页面并重试。', 'Local storage unavailable. Keep this page open and retry.')
  const message = t('尚未保存到服务器，本机已保留草稿。', 'Draft saved locally. Sync failed.')
  if (status.reason === 'network') return message + t('请检查网络连接。', ' Check your connection.')
  if (status.reason === 'access') return message + t('请检查访问令牌。', ' Check your access token.')
  return message
}

export const Privacy = createContext<{
  space: string
  tutorAvailable: boolean
  preview: HTMLElement | null
  previewToken?: string
  setPreviewToken: (token?: string) => void
  sync: HTMLElement | null
  offline: boolean
  staleSources: boolean
  jumpToCenter: (id: string) => void
} | null>(null)

export function SyncStatus({ label, status, conflict }: {
  label: string
  status: SaveStatus
  conflict?: boolean
}) {
  const { t } = useLanguage()
  const panel = useContext(Privacy)
  if (!panel?.sync) return null
  const unsaved = typeof status === 'object'
  const state = unsaved
    ? panel.offline && status.local ? t('离线暂存', 'Saved offline') : t('未同步', 'Not synced')
    : server && status === 'saved' ? t('已同步', 'Synced') : saveMessage(t, status)
  return createPortal(
    <div className="vf-sync" data-unsaved={unsaved}>
      <p aria-live="polite" aria-atomic="true">{label} · {state}</p>
      {unsaved && (
        <>
          <p className="om-muted-note">{saveMessage(t, status)}</p>
          <button className="self-start" onClick={() => panel.jumpToCenter('sync-action')}>
            {t(`返回${label}${conflict ? '核对' : '重试'}`, `${conflict ? 'Review' : 'Retry'} · ${label}`)}
          </button>
        </>
      )}
    </div>,
    panel.sync,
  )
}
