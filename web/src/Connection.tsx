import { useLanguage } from './language'
import { useState } from 'react'
import { AccessDenied, checkServer } from './api'
import { saveConnection, server, storageUnavailable, tokenForServer, webOrigin } from './storage'

export function serverURL(address: string) {
  if (!/^https?:\/\/[^/?#@\\\s]+\/?$/i.test(address)) return null
  try {
    return new URL(address)
  } catch {
    return null
  }
}

export function Connection({ open = false, onReady }: { open?: boolean; onReady?: () => void }) {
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
      setError(reason instanceof AccessDenied ? reason.message : t('连接失败，请检查服务器地址和网络。', 'Connection failed. Check the server address and network.'))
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
    <details className="om-connection" open={open}>
      <summary>{t('连接设置', 'Connection settings')}</summary>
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
          <label>
            {t('服务器地址（Server URL）', 'Server URL')}
            <input
              required
              inputMode="url"
              placeholder="http://127.0.0.1:8000"
              value={address}
              onChange={(event) => changeAddress(event.target.value)}
            />
          </label>
          {webOrigin && address !== webOrigin && (
            <button type="button" onClick={() => changeAddress(webOrigin)}>{t('使用本站地址', 'Use this site')}</button>
          )}
          <label>
            {t('访问令牌（VERAFOLIO_ACCESS_TOKEN，可选）', 'Access token (optional)')}
            <input type="password" value={token} onChange={(event) => setToken(event.target.value)} />
          </label>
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
          <button className="primary" disabled={!!plaintext && !trusted}>
            {pending ? t('正在检查连接…', 'Checking connection…') : t('检查并连接', 'Check and connect')}
          </button>
        </fieldset>
      </form>
    </details>
  )
}
