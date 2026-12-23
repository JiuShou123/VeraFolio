import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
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
  const [kind,setKind] = useState<string>()
  const s3 = (kind ?? saved.data?.kind) === 'S3'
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
        endpoint:String(fields.get('endpoint')).trim(),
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
  return <form ref={form} autoComplete="off" onSubmit={e => {e.preventDefault();operation.mutate('save')}}>
    <fieldset className="om-transfer" disabled={operation.isPending}>
      <legend>WebDAV / S3</legend>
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
      <label>{t('存储类型','Storage type')}
        <select value={s3?'S3':'WebDAV'} onChange={e => setKind(e.target.value)}>
          <option>WebDAV</option><option>S3</option>
        </select>
      </label>
      <p>{s3 ? t('请输入 HTTPS 存储桶地址，R2 的区域填 auto。','Enter the HTTPS bucket URL. For R2 use region auto.')
        : t('请使用自己的 HTTPS 文件夹。','Use your own HTTPS folder.')}
        {t('网页端需允许跨域请求 (CORS)。检查只读写随机测试文件。',
          ' Web requires CORS. The check only writes and reads a random test file.')}</p>
      {s3 && <label>{t('区域','Region')}
        <input required name="region" defaultValue={saved.data?.kind === 'S3'?saved.data.region:'auto'} />
      </label>}
      <label>{t('存储地址','Storage URL')}
        <input required name="endpoint" inputMode="url" placeholder={s3?'https://s3.example.org/bucket':'https://example.org/dav/study'}
          key={String(s3)+saved.data?.endpoint} defaultValue={s3 === (saved.data?.kind === 'S3')?saved.data?.endpoint:''}
          onChange={() => {(form.current!.elements.namedItem('secret') as HTMLInputElement).value = ''}}/>
      </label>
      <label>{s3?'Access Key ID':t('WebDAV 用户名','WebDAV username')}
        <input key={String(s3)} required name="account" /></label>
      <label>{s3?'Secret Access Key':t('应用密码','App password')}
        <input key={String(s3)} required name="secret" type="password" /></label>
      <button>{t('检查读写并保存','Check access and save')}</button>
      {saved.data && <button type="button" onClick={() => operation.mutate('remove')}>
        {t('移除本机同步配置','Forget on this device')}</button>}
      {operation.isError && <p role="alert">{operation.variables === 'sync'
        ? t('同步未完成。请核对当前地址、文件完整性、网络和权限后重试。','Check the current URL, file integrity, network and access before retrying.')
        : t('读写检查失败。请核对地址、凭据、网络和 CORS 后重试。',
        'Access check failed. Check URL, credentials, network and CORS, then retry.')}</p>}
    </fieldset>
  </form>
}
