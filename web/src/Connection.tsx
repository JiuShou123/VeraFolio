import { useState } from 'react'
import { AccessDenied, checkServer } from './api'
import { server, tokenForServer, useServer, webOrigin } from './storage'

export function Connection({ open = false }: { open?: boolean }) {
  const [address, setAddress] = useState(server)
  const [token, setToken] = useState(tokenForServer)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  async function connect() {
    setError('')
    let url: URL
    try {
      url = new URL(address)
      if (!/^https?:\/\/[^/?#@\\\s]+\/?$/i.test(address)) throw new Error()
    } catch {
      setError('请填写 http 或 https 服务器地址，不含账号、路径或查询参数。')
      return
    }
    setPending(true)
    try {
      await checkServer(url.origin, token.trim())
      await useServer(url.origin, token.trim())
    } catch (reason) {
      setError(reason instanceof AccessDenied ? reason.message : '连接失败，请检查服务器地址和网络。')
      setPending(false)
    }
  }

  return (
    <details className="scope-editor connection" open={open}>
      <summary>连接设置</summary>
      <form autoComplete="off" onSubmit={(event) => {
        event.preventDefault()
        void connect()
      }}>
        <fieldset disabled={pending}>
          <label>
            服务器地址（Server URL）
            <input
              required
              inputMode="url"
              placeholder="http://127.0.0.1:8000"
              value={address}
              onChange={(event) => {
                setAddress(event.target.value)
                setToken('')
                setError('')
              }}
            />
          </label>
          <label>
            访问令牌（ACCESS_TOKEN，可选）
            <input type="password" value={token} onChange={(event) => setToken(event.target.value)} />
          </label>
          <p>仅连接可信服务器。地址保存在本机，令牌仅在本次会话使用。</p>
          {error && <p role="alert">{error}</p>}
          <button className="primary">{pending ? '正在检查连接…' : '检查并连接'}</button>
        </fieldset>
      </form>
    </details>
  )
}
