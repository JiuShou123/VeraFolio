import { preferenceKey } from './persistence'
import { useState } from 'react'
import { serverURL } from './Connection'
import { useLanguage } from './language'
import { server } from './storage'
import { StorageSettings } from './StorageSettings'
import { ArchiveSettings } from './ArchiveSettings'
import type { Space } from './api'

const hubKey = preferenceKey('sync-hub')

export function HubSync({catalog}: {catalog:Space[]}) {
  const { t } = useLanguage()
  const [address,setAddress] = useState(() => localStorage.getItem(hubKey) ?? '')
  const [token,setToken] = useState('')
  const [trusted,setTrusted] = useState(false)
  const [pending,setPending] = useState(false)
  const [error,setError] = useState('')
  if (server) return null
  const url = serverURL(address.trim())
  const plaintext = url?.protocol === 'http:' && !['localhost','127.0.0.1','[::1]'].includes(url.hostname)

  async function sync() {
    if (!url) return setError(t('请输入不含账号和路径的 HTTP 或 HTTPS 地址。','Enter an HTTP or HTTPS origin without credentials or a path.'))
    if (plaintext && !trusted) return
    setPending(true)
    setError('')
    try {
      const {localRequest} = await import('./localVault')
      const result = await localRequest<{sent:number;received:number}>('/sync','POST',{endpoint:url.origin,token:token.trim()})
      localStorage.setItem(hubKey,url.origin)
      localStorage.setItem(hubKey + ':last',JSON.stringify(result))
      const selected = new URL(location.href).searchParams.get('space')
      if (selected && !(await localRequest<Space[]>('','GET')).some(s => s.id === selected)) location.replace('/')
      else location.reload()
    } catch (reason) {
      if (!(reason instanceof Error)) throw reason
      setPending(false)
      setError(t('同步未完成。请核对地址、令牌和网络后重试。','Sync incomplete. Check the address, token and network, then retry.'))
    }
  }
  const last = localStorage.getItem(hubKey + ':last')
  const result = last && JSON.parse(last)
  return <div className="om-connection">
    <form autoComplete="off" onSubmit={event => {event.preventDefault(); void sync()}}>
      <fieldset disabled={pending}>
        <legend>FastAPI Sync Hub</legend>
        <label>{t('同步中心地址','Sync hub URL')}
          <input required inputMode="url" placeholder="https://hub.example.org" value={address}
            onChange={e => {setAddress(e.target.value);setTrusted(false);setToken('');setError('')}} />
        </label>
        <label>{t('同步令牌（可选，仅本次使用）','Sync token (optional, used once)')}
          <input type="password" value={token} onChange={e => setToken(e.target.value)} />
        </label>
        <p>{t('只连接自己的同步中心。双向合并全部空间的原文件、学习记录和删除操作，保留本机设置。',
          'Use your own hub. Sync original files, study records and deletions across all spaces. Settings stay local.')}</p>
        {plaintext && <label className="om-connection-trust">
          <input type="checkbox" checked={trusted} onChange={e => setTrusted(e.target.checked)} />
          {t('我同意用 HTTP 明文发送资料和令牌至 ','I agree to send materials and the token over unencrypted HTTP to ')}{url.host}
        </label>}
        {error && <p role="alert">{error}</p>}
        {result && address === localStorage.getItem(hubKey) && <p role="status">
          {t('上次同步上传 ','Last sync sent ')}{result.sent}{t(' 条，接收 ', ' changes and received ')}{result.received}{t(' 条。','.')}
        </p>}
        <button className="primary" disabled={plaintext && !trusted}>
          {pending ? t('同步中…','Syncing…') : t('同步全部空间','Sync all spaces')}
        </button>
      </fieldset>
    </form>
    <StorageSettings />
    <ArchiveSettings catalog={catalog} />
  </div>
}
