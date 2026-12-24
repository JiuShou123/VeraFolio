import { Cloud } from 'lucide-react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { useLanguage } from './language'
import { jianguoyunEndpoint } from './jianguoyun'
import { configure, JianguoyunListLimitError, readTarget } from './storageSync'
import { setSyncState, useSyncBadge } from './syncStatus'
import type { Space } from './api'

export function StorageSettings() {
  const {t} = useLanguage()
  const badge = useSyncBadge(t)
  const client = useQueryClient()
  const saved = useQuery({queryKey:['sync-target'],queryFn:async () => (await readTarget()) ?? null,networkMode:'always'})
  const form = useRef<HTMLFormElement>(null)
  const [kind,setKind] = useState<string>()
  const savedKind = saved.data?.kind === 'WebDAV' && saved.data.endpoint === jianguoyunEndpoint
    ? 'Jianguoyun' : saved.data?.kind
  const selectedKind = kind ?? savedKind ?? 'WebDAV'
  const targetKey = selectedKind + saved.data?.revision
  const s3 = selectedKind === 'S3'
  const jianguoyun = selectedKind === 'Jianguoyun'
  const operation = useMutation({
    networkMode:'always',gcTime:0,
    mutationFn:async (action:'save'|'remove'|'sync') => {
      if (action === 'sync') {
        const {localRequest} = await import('./localVault')
        await localRequest('/sync','POST',{revision:saved.data!.revision})
        const selected = new URL(location.href).searchParams.get('space')
        if (selected && !(await localRequest<Space[]>('','GET')).some(s => s.id === selected)) location.replace('/')
        else location.reload()
        return
      }
      if (action === 'remove') return configure(null)
      const fields = new FormData(form.current!)
      await configure({...(s3 ? {kind:'S3',region:String(fields.get('region')).trim()} : {kind:'WebDAV'}),
        endpoint:jianguoyun ? jianguoyunEndpoint : String(fields.get('endpoint')).trim(),
        account:String(fields.get('account')).trim(), secret:String(fields.get('secret'))})
    },
    onError:async (_,action) => {
      if (action === 'sync') {
        const current = await saved.refetch()
        setSyncState(current.data ? 'failed' : null)
        await client.invalidateQueries({queryKey:['middleware']})
      }
    },
    onSuccess:async () => {
      form.current?.reset()
      await saved.refetch()
      setKind(undefined)
      await client.invalidateQueries({queryKey:['middleware']})
    },
  })
  if (saved.isPending) return null
  if (saved.isError) return <p role="alert">{t('无法读取同步设置。','Cannot read sync settings.')}</p>
  return <details name="settings-sync" className="om-connection">
    <summary><Cloud aria-hidden/><span>WebDAV / S3</span>
      {saved.data && <span className={badge.tone} role="status">{badge.label}</span>}
    </summary>
    <form ref={form} autoComplete="off" onSubmit={e => {e.preventDefault();operation.mutate('save')}}>
      <fieldset disabled={operation.isPending}>
        {saved.data && <>
          <p>{t('与以下地址合并全部空间的原文件、学习记录和删除操作。','Merge originals, study records and deletions across all spaces with ')}
            {saved.data.endpoint}</p>
          <button type="button" className="om-settings-submit" onClick={() => operation.mutate('sync')}>
            {operation.isPending && operation.variables === 'sync' ? t('同步中…','Syncing…') : t('立即同步','Sync now')}
          </button>
        </>}
        <div className="om-preferences">
          <div className="flex items-end gap-2">
            <label className="flex-1">{t('存储类型','Storage type')}
              <select value={selectedKind} onChange={e => setKind(e.target.value)}>
                <option>WebDAV</option><option>S3</option>
                <option value="Jianguoyun">{t('坚果云','Jianguoyun')}</option>
              </select>
            </label>
            <button type="button" aria-pressed={jianguoyun} className={jianguoyun ? 'om-settings-submit' : undefined}
              onClick={() => setKind(jianguoyun ? 'WebDAV' : 'Jianguoyun')}>{t('坚果云','Jianguoyun')}</button>
          </div>
          {s3 && <label>{t('区域','Region')}
            <input required name="region" defaultValue={saved.data?.kind === 'S3'?saved.data.region:'auto'} />
          </label>}
          <label className={s3 ? 'om-wide' : undefined}>{t('存储地址','Storage URL')}
            <input required={!jianguoyun} readOnly={jianguoyun} name="endpoint" inputMode="url"
              key={targetKey}
              defaultValue={jianguoyun ? jianguoyunEndpoint : selectedKind === savedKind ? saved.data?.endpoint : ''}
              onChange={() => {(form.current!.elements.namedItem('secret') as HTMLInputElement).value = ''}}/>
          </label>
          {jianguoyun && <p className="om-wide" id="jianguoyun-password">
            {t('在坚果云「账户信息 → 安全选项 → 第三方应用管理」添加应用密码。请勿填登录密码。',
              'In Jianguoyun, open Account info → Security → Third-party apps. Create an app password. Do not enter your login password.')}
          </p>}
          <label>{s3 ? 'Access Key ID' : jianguoyun ? t('坚果云账号','Jianguoyun account') : t('WebDAV 用户名','WebDAV username')}
            <input key={targetKey} required name="account" /></label>
          <label>{s3?'Secret Access Key':t('应用密码','App password')}
            <input key={targetKey} required name="secret" type="password" autoComplete="new-password"
              aria-describedby={jianguoyun ? 'jianguoyun-password' : undefined} /></label>
        </div>
        <p>{jianguoyun ? t('Windows 和 Android 直连坚果云。本机开发网页由 Vite 转发，静态网页需坚果云允许跨域请求（CORS）。',
          'Windows and Android connect directly. Vite relays requests on localhost. Static sites need Jianguoyun to allow CORS.')
          : s3 ? t('请填写 HTTPS 存储桶地址，R2 的区域填 auto。','Enter the HTTPS bucket URL. For R2 use region auto.')
          : t('请使用自己的 HTTPS 文件夹。','Use your own HTTPS folder.')}
          {!jianguoyun && t('网页端需允许跨域请求（CORS）。',' Web requires CORS.')}
          {t('检查仅使用测试文件。',' The check uses a test file only.')}</p>
        <div className="flex gap-2 flex-wrap">
          <button className="om-settings-submit">{operation.isPending && operation.variables === 'save'
            ? t('正在检查…','Checking…') : t('检查读写并保存','Check access and save')}</button>
          {saved.data && <button type="button" onClick={() => operation.mutate('remove')}>
            {t('移除本机同步配置','Forget on this device')}</button>}
        </div>
        {operation.isError && <p role="alert">{operation.error instanceof JianguoyunListLimitError
          ? t('坚果云目录达到单次列出 750 项的上限，已停止同步。请用离线归档转移资料。',
            'Jianguoyun returned its limit of 750 entries. Sync stopped. Use an offline archive to transfer your data.')
          : operation.variables === 'sync'
          ? t('同步未完成。请核对当前地址、文件完整性、网络和权限后重试。','Check the current URL, file integrity, network and access before retrying.')
          : t('读写检查失败。请核对地址、凭据、网络和 CORS 后重试。',
          'Access check failed. Check URL, credentials, network and CORS, then retry.')}</p>}
      </fieldset>
    </form>
  </details>
}
