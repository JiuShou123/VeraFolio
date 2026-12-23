import { useState } from 'react'
import { AccessDenied, checkServer } from './api'
import { saveConnection, server, storageUnavailable, tokenForServer, webOrigin } from './storage'

function serverURL(address: string) {
  if (!/^https?:\/\/[^/?#@\\\s]+\/?$/i.test(address)) return null
  try {
    return new URL(address)
  } catch {
    return null
  }
}

export function Connection({ open = false, onReady }: { open?: boolean; onReady?: () => void }) {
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
    if (!url) return setError('请填写 http 或 https 服务器地址，不含账号、路径或查询参数。')
    if (plaintext && !trusted) return
    setError('')
    setPending(true)
    try {
      await checkServer(url.origin, token.trim())
    } catch (reason) {
      setError(reason instanceof AccessDenied ? reason.message : '连接失败，请检查服务器地址和网络。')
      setPending(false)
      return
    }
    try {
      await saveConnection(url.origin, token.trim())
      if (storageUnavailable) onReady?.()
    } catch {
      setError('连接已通过自检，但设置尚未保存。请检查本机存储后重试。')
      setPending(false)
    }
  }

  if (storageUnavailable && !onReady && !server)
    return <p>本机连接设置不可用，刷新后可选择临时连接。</p>

  return (
    <details className="om-connection" open={open}>
      <summary>连接设置</summary>
      {server && !storageUnavailable && (
        <button type="button" disabled={pending} onClick={() => saveConnection('', '').catch(() =>
          setError('切换失败，请检查本机存储。'))}>返回本地独立模式</button>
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
            服务器地址（Server URL）
            <input
              required
              inputMode="url"
              placeholder="http://127.0.0.1:8000"
              value={address}
              onChange={(event) => changeAddress(event.target.value)}
            />
          </label>
          {webOrigin && address !== webOrigin && (
            <button type="button" onClick={() => changeAddress(webOrigin)}>使用本站地址</button>
          )}
          <label>
            访问令牌（ACCESS_TOKEN，可选）
            <input type="password" value={token} onChange={(event) => setToken(event.target.value)} />
          </label>
          <p>
            {storageUnavailable
              ? '只可临时连接可信服务器。刷新后需重新检查连接。'
              : '仅连接可信服务器。地址保存在本机，令牌仅在本次会话使用。'}
          </p>
          {plaintext && (
            <label className="om-connection-trust">
              <input type="checkbox" checked={trusted} onChange={(e) => setTrusted(e.target.checked)} />
              我信任 {url.host}，同意用 HTTP 明文发送令牌和资料。建议改用 HTTPS。
            </label>
          )}
          {error && <p role="alert">{error}</p>}
          <button className="primary" disabled={!!plaintext && !trusted}>
            {pending ? '正在检查连接…' : '检查并连接'}
          </button>
        </fieldset>
      </form>
    </details>
  )
}
