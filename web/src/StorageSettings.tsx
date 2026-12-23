import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef } from 'react'
import { useLanguage } from './language'
import { configure, readTarget } from './storageSync'
import { setSyncState, useSyncBadge } from './syncStatus'
import type { Space } from './api'

export function StorageSettings() {
  const {t} = useLanguage()
  const badge = useSyncBadge(t)
  const client = useQueryClient()
  const saved = useQuery({queryKey:['sync-target'],queryFn:async () => (await readTarget()) ?? null,networkMode:'always'})
  const form = useRef<HTMLFormElement>(null)
  const operation = useMutation({
    networkMode:'always',gcTime:0,
    mutationFn:async (action:'save'|'remove'|'sync') => {
      if (action === 'sync') {
        const {localRequest} = await import('./localVault')
        await localRequest('/sync','POST')
        const selected = new URL(location.href).searchParams.get('space')
        if (selected && !(await localRequest<Space[]>('','GET')).some(s => s.id === selected)) location.replace('/')
        else location.reload()
        return
      }
      if (action === 'remove') return configure(null)
      const fields = new FormData(form.current!)
      await configure({kind:'WebDAV', endpoint:String(fields.get('endpoint')).trim(),
        account:String(fields.get('account')).trim(), secret:String(fields.get('secret'))})
    },
    onError:(_,action) => {
      if (action === 'sync') setSyncState('failed')
    },
    onSuccess:async () => {
      form.current?.reset()
      await saved.refetch()
      await client.invalidateQueries({queryKey:['middleware']})
    },
  })
  if (saved.isPending) return null
  if (saved.isError) return <p role="alert">{t('无法读取同步设置。','Cannot read sync settings.')}</p>
  return <form ref={form} autoComplete="off" onSubmit={e => {e.preventDefault();operation.mutate('save')}}>
    <fieldset className="om-transfer" disabled={operation.isPending}>
      <legend>WebDAV</legend>
      <div className="om-section-header">
        <span>{t('跨设备同步','Device sync')}</span>
        <span className={badge.tone} role="status">{badge.label}</span>
      </div>
      {saved.data && <>
        <p>{t('合并全部空间的原文件、学习记录和删除操作至 ','Merge all originals, study records and deletions with ')}
          {saved.data.endpoint}</p>
        <button type="button" className="primary" onClick={() => operation.mutate('sync')}>
          {operation.isPending && operation.variables === 'sync' ? t('同步中…','Syncing…') : t('立即同步','Sync now')}
        </button>
      </>}
      <p>{t('请使用自己的 HTTPS 文件夹。网页端需允许跨域请求 (CORS)。检查只读写随机测试文件。',
        'Use your own HTTPS folder. Web requires CORS. The check only writes and reads a random test file.')}</p>
      <label>{t('存储地址','Storage URL')}
        <input required name="endpoint" inputMode="url" placeholder="https://example.org/dav/study"
          key={saved.data?.endpoint} defaultValue={saved.data?.endpoint}
          onChange={() => {(form.current!.elements.namedItem('secret') as HTMLInputElement).value = ''}}/>
      </label>
      <label>{t('WebDAV 用户名','WebDAV username')}<input required name="account" /></label>
      <label>{t('应用密码','App password')}<input required name="secret" type="password" /></label>
      <button>{t('检查读写并保存','Check access and save')}</button>
      {saved.data && <button type="button" onClick={() => operation.mutate('remove')}>
        {t('移除本机同步配置','Forget on this device')}</button>}
      {operation.isError && <p role="alert">{operation.variables === 'sync'
        ? t('同步未完成。请检查文件完整性、网络和访问权限后重试。','Check file integrity, network and access before retrying.')
        : t('读写检查失败。请核对地址、凭据、网络和 CORS 后重试。',
        'Access check failed. Check URL, credentials, network and CORS, then retry.')}</p>}
    </fieldset>
  </form>
}
