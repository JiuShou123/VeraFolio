import { server } from './storage'
import { createContext, useContext } from 'react'
import { createPortal } from 'react-dom'

export const pendingSync = '尚未保存到服务器，本机已保留草稿。'
export const storageError = '尚未保存，本机存储不可用。请保留页面并重试。'

export const Privacy = createContext<{
  preview: HTMLElement | null
  previewToken?: string
  setPreviewToken: (token?: string) => void
  sync: HTMLElement | null
  offline: boolean
  staleSources: boolean
  jumpToCenter: (id: string) => void
} | null>(null)

export function SyncStatus({ label, status, conflict, local }: {
  label: string
  status: string
  conflict?: boolean
  local?: boolean
}) {
  const panel = useContext(Privacy)
  if (!panel?.sync) return null
  const unsaved = status.startsWith('尚未保存')
  const state = unsaved
    ? panel.offline && local ? '离线暂存' : '未同步'
    : server && status === '已保存' ? '已同步' : status
  return createPortal(
    <>
      <p aria-live="polite">{label} · {state}</p>
      {unsaved && (
        <>
          <p className="om-muted-note">{status}</p>
          <button className="self-start" onClick={() => panel.jumpToCenter('sync-action')}>
            返回{label}{conflict ? '核对' : '重试'}
          </button>
        </>
      )}
    </>,
    panel.sync,
  )
}
