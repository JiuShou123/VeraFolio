import { Cable } from 'lucide-react'
import { useLanguage } from './language'
import { useState } from 'react'
import { AccessDenied, checkServer } from './api'
import { saveConnection, server, storageUnavailable, tokenForServer, webOrigin } from './storage'

export function serverURL(address: string) {
  if (!/^https?:\/\/[^/?#@\\\s]+\/?$/i.test(address)) return null
  try {
    return new URL(address)
  } catch (error) {
    if (!(error instanceof TypeError)) throw error
    return null
  }
}

export function Connection({ open = false, onReady, sync }: { open?: boolean; onReady?: () => void; sync?: boolean }) {
  const { t } = useLanguage()
  const [address, setAddress] = useState(server)
  const [token, setToken] = useState(tokenForServer)
  const [trusted, setTrusted] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const url = serverURL(address.trim())
  const plaintext = token.trim() && url?.protocol === 'http:' &&
    !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)

  function changeAddress(value: string) {
    setAddress(value)
    setTrusted(false)
    setToken('')
    setError('')
  }

  async function connect() {
    if (!url) return setError(t('请填写 http 或 https 服务器地址，不含账号、路径或查询参数。', 'Enter an HTTP or HTTPS server address without credentials, paths or query parameters.'))
    if (plaintext && !trusted) return
    setError('')
    setPending(true)
    try {
      await checkServer(url.origin, token.trim())
    } catch (reason) {
      setError(reason instanceof AccessDenied
        ? t(reason.message, 'Invalid access token. Check VERAFOLIO_ACCESS_TOKEN.')
        : t('连接失败，请检查服务器地址和网络。', 'Connection failed. Check the server address and network.'))
      setPending(false)
      return
    }
    try {
      await saveConnection(url.origin, token.trim())
      if (storageUnavailable) onReady?.()
    } catch {
      setError(t('连接已通过自检，但设置尚未保存。请检查本机存储后重试。', 'Connection verified, but settings were not saved. Check local storage and retry.'))
      setPending(false)
    }
  }

  if (storageUnavailable && !onReady && !server)
    return <p>{t('本机连接设置不可用，刷新后可选择临时连接。', 'Connection settings unavailable. Refresh to connect temporarily.')}</p>

  return (
    <details className="om-connection" name={sync ? 'settings-sync' : undefined} open={open}>
      <summary><Cable aria-hidden/>{t('连接设置', 'Connection settings')}</summary>
      {sync && <p>{t('切换服务器会打开独立的学习空间，本机资料保留在此设备。', 'Switching servers opens separate spaces. Local materials stay on this device.')}</p>}
      {server && !storageUnavailable && (
        <button type="button" disabled={pending} onClick={() => saveConnection('', '').catch(() =>
          setError(t('切换失败，请检查本机存储。', 'Unable to switch. Check local storage.')))}>{t('返回本地独立模式', 'Return to standalone mode')}</button>
      )}
      <form
        autoComplete="off"
        onSubmit={(event) => {
          event.preventDefault()
          void connect()
        }}
      >
        <fieldset disabled={pending}>
          <div className="om-preferences">
            <label>
              {t('服务器地址', 'Server URL')}
              <input
                required
                inputMode="url"
                value={address}
                onChange={(event) => changeAddress(event.target.value)}
              />
            </label>
            <label>
              {t('访问令牌（可选）', 'Access token (optional)')}
              <small>VERAFOLIO_ACCESS_TOKEN</small>
              <input type="password" autoComplete="new-password" value={token} onChange={(event) => setToken(event.target.value)} />
            </label>
          </div>
          {webOrigin && address !== webOrigin && (
            <button type="button" onClick={() => changeAddress(webOrigin)}>{t('使用本站地址', 'Use this site')}</button>
          )}
          <p>
            {storageUnavailable
              ? t('只可临时连接可信服务器。刷新后需重新检查连接。', 'Only connect to trusted servers. Check the connection again after refreshing.')
              : t('仅连接可信服务器。地址保存在本机，令牌仅在本次会话使用。', 'Only connect to trusted servers. The address stays on this device. The token lasts for this session.')}
          </p>
          {plaintext && (
            <label className="om-connection-trust">
              <input type="checkbox" checked={trusted} onChange={(e) => setTrusted(e.target.checked)} />
              {t('我信任', 'I trust')} {url.host}{t('，同意用 HTTP 明文发送令牌和资料。建议改用 HTTPS。', ' and agree to send my token and materials over unencrypted HTTP. HTTPS is recommended.')}
            </label>
          )}
          {error && <p role="alert">{error}</p>}
          <button className="om-settings-submit" disabled={!!plaintext && !trusted}>
            {pending ? t('正在检查连接…', 'Checking connection…') : t('检查并连接', 'Check and connect')}
          </button>
        </fieldset>
      </form>
    </details>
  )
}
