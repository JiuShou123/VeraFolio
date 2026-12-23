import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Retrieval } from './retrieval'
import { RetrievalSettings } from './RetrievalSettings'
import { useRef } from 'react'
import { request } from './api'
import { useLanguage } from './language'
import { localSettings, saveProvider, removeProvider, type Middleware, type Models } from './providers'
import { server } from './storage'

function ReadinessMatrix({ readiness }: Pick<Middleware, 'readiness'>) {
  const { t } = useLanguage()
  const labels = {
    ready: ['ok', t('就绪', 'Ready')],
    local_fallback: ['warn', t('本地替代', 'Local fallback')],
    blocked: ['err', t('未就绪', 'Blocked')],
  }
  const rows = {
    reading: [t('阅读与解析', 'Reading and parsing'), t('在资料与目录中导入。', 'Import from Sources.')],
    vector: [t('向量检索', 'Vector search'), t('使用本地检索，或配置嵌入服务。', 'Search locally or configure embeddings.')],
    tutor: [t('AI 辅导', 'AI tutoring'), server ? t('在服务器配置模型服务。', 'Configure the provider on the hub.') :
      t('在中间件中检查并保存模型。', 'Check and save models under Middleware.')],
    vision: [t('图像提取', 'Vision extraction'), t('本机识别中英文。外发前请选用支持图像的主模型。', 'Local Chinese and English OCR. Choose a vision-capable main model for external extraction.')],
    sandbox: [t('沙箱核验', 'Sandbox verification'), t('连接已安装核验镜像的服务器。', 'Connect a hub with the verifier image.')],
    native: [t('C/C++ 编译', 'C/C++ compilation'), t('请连接装有 Docker 核验镜像的 FastAPI 服务器。离线可运行 Python 子集。', 'Connect a FastAPI hub with the Docker verifier. A Python subset runs offline.')],
    sync: [t('跨设备同步', 'Cross-device sync'), t('在同步中配置通道。', 'Configure an endpoint in Sync.')],
  }
  const heading = t('能力就绪矩阵', 'Capability readiness')
  return (
    <>
      <h2>{heading}</h2>
      <ul aria-label={heading} className="om-readiness">
        {(Object.keys(rows) as (keyof typeof rows)[]).map(id => {
          const state = readiness[id]
          const [tone, label] = labels[state]
          return (
            <li key={id}>
              <div className="om-section-header">{rows[id][0]}<span className={'om-badge om-badge-' + tone}>{label}</span></div>
              {state !== 'ready' && <p className="om-muted-note">{rows[id][1]}</p>}
            </li>
          )
        })}
      </ul>
    </>
  )
}

export function MiddlewareSettings({ space, modelsVisible }: { space: string; modelsVisible: boolean }) {
  const { t } = useLanguage()
  const path = '/' + space + '/middleware'
  const cache = useQueryClient()
  const form = useRef<HTMLFormElement>(null)
  const secret = useRef<HTMLInputElement>(null)
  const query = useQuery<Middleware>({
    queryKey: ['middleware', space],
    queryFn: () => server ? request<Middleware>(path) : localSettings(),
  })
  const index = useQuery({
    queryKey: ['retrieval',space], queryFn: () => request<Retrieval>('/' + space + '/retrieval'), gcTime: 0,
  })
  const save = useMutation({
    networkMode: 'always',
    gcTime: 0,
    mutationFn: async (remove: boolean) => {
      if (remove) return removeProvider()
      const data = new FormData(form.current!)
      const field = (id: string) => String(data.get(id)).trim()
      const models: Models = { main: field('main'), task: field('task'), embedding: field('embedding') || null }
      if (server) await request(path, 'PUT', models)
      else await saveProvider(field('address'), field('secret'), models)
    },
    onSuccess: async () => {
      if (secret.current) secret.current.value = ''
      await query.refetch()
      await cache.invalidateQueries({ queryKey: ['retrieval'] })
      await cache.invalidateQueries({ queryKey: ['space'] })
    },
  })
  if (query.isPending) return <p>{t('检查能力中…', 'Checking capabilities…')}</p>
  if (query.isError) return <p role="alert">{t('无法读取配置。', 'Cannot load settings.')} <button onClick={() => query.refetch()}>{t('重试', 'Retry')}</button></p>
  const { provider, models, editable, readiness } = query.data
  return (
    <>
      <div hidden={!modelsVisible}>
        <h2>{t('模型服务', 'Model provider')}</h2>
        {server && <p>{t('服务器管理密钥', 'Hub-managed credentials')} · {provider || t('尚未配置', 'Not configured')}</p>}
        {!editable && models && <p>{models.main} / {models.task}</p>}
        {editable && (
          <form key={provider} ref={form} autoComplete="off" onChange={() => save.reset()}
            onSubmit={event => { event.preventDefault(); save.mutate(false) }}>
            <fieldset disabled={save.isPending}>
              <div className="om-preferences">
                {!server && <>
                  <label>{t('服务地址', 'Provider URL')}
                    <input name="address" type="url" required onChange={() => { secret.current!.value = '' }} placeholder="https://…/v1" defaultValue={provider ?? ''} />
                  </label>
                  <label>{t('API 密钥', 'API key')}
                    <input ref={secret} name="secret" type="password" autoComplete="new-password"
                      placeholder={provider ? t('地址不变时留空复用', 'Leave blank to reuse at same URL') : t('可选', 'Optional')} />
                  </label>
                </>}
                <label>{t('主模型', 'Main model')}<input required pattern="\S+" name="main" maxLength={200} defaultValue={models?.main} /></label>
                <label>{t('任务模型', 'Task model')}<input required pattern="\S+" name="task" maxLength={200} defaultValue={models?.task} /></label>
                <label>{t('嵌入模型', 'Embedding model')}<input pattern="\S+" name="embedding" maxLength={200} defaultValue={models?.embedding ?? ''} placeholder={t('可选', 'Optional')} /></label>
              </div>
              {!server && <p className="om-muted-note">{t('密钥仅保存在此设备，供三个模型共用。请使用支持跨域访问的可信服务。', 'One key is shared across models on this device. Choose a trusted provider that supports CORS.')}</p>}
              <p className="om-muted-note">{t('检查仅发送测试文本，可能产生费用。', 'Checks send test text only and may incur charges.')}</p>
              <div className="flex gap-2 flex-wrap my-2">
                <button className="primary">{save.isPending ? t('正在检查…', 'Checking…') : t('检查并保存', 'Check and save')}</button>
                {!server && provider && <button type="button" onClick={() => save.mutate(true)}>{t('移除服务', 'Remove provider')}</button>}
              </div>
            </fieldset>
            {save.isError && <p role="alert">{t('未保存。请检查本机存储、HTTPS 地址、密钥和模型名称。', 'Not saved. Check device storage, HTTPS address, key and model names.')}</p>}
            {save.isSuccess && <p role="status">{save.variables ? t('已移除服务。', 'Provider removed.') : t('连接成功，已保存。', 'Connected and saved.')}</p>}
          </form>
        )}
        {index.isError && <p role="alert">{t('无法读取索引。', 'Cannot read the index.')}</p>}
        {index.data && <RetrievalSettings key={space} space={space} data={index.data} />}
      </div>
      <ReadinessMatrix readiness={index.data?.active.provider === 'openai' || index.data?.active.backend === 'qdrant'
        ? { ...readiness, vector: index.data.index_health === 'ready' ? 'ready' : 'local_fallback' }
        : readiness} />
    </>
  )
}
