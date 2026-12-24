import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Retrieval } from './retrieval'
import { RetrievalSettings } from './RetrievalSettings'
import { useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { ArrowUp, ArrowDown, ChartNoAxesColumn, ChevronRight, Plus, Trash2 } from 'lucide-react'
import { request } from './api'
import { useLanguage } from './language'
import { audioRequirement, localSettings, saveProvider, removeProvider, type Middleware, type Models } from './providers'
import { server } from './storage'

function ReadinessMatrix({ readiness, audio_languages }: Pick<Middleware, 'readiness' | 'audio_languages'>) {
  const { t, output } = useLanguage()
  const audio = audioRequirement(t, output, audio_languages)
  const labels = {
    ready: ['ok', t('就绪', 'Ready')],
    local_fallback: ['warn', t('本地替代', 'Local fallback')],
    blocked: ['err', t('未就绪', 'Blocked')],
  }
  const rows = {
    reading: [t('阅读与解析', 'Reading and parsing'), t('在「资料」中导入。', 'Import from Sources.')],
    vector: [t('向量检索', 'Vector search'), t('使用本地检索，或配置嵌入服务。', 'Search locally or configure embeddings.')],
    tutor: [t('AI 辅导', 'AI tutoring'), server ? t('在服务器配置模型服务。', 'Configure the provider on the hub.') :
      t('在「模型与检索」中检查并保存模型。', 'Check and save a provider in Models and retrieval.')],
    vision: [t('图像提取', 'Vision extraction'), t('本机可识别中英文。外发需支持图像的主模型。', 'Local OCR supports Chinese and English. External OCR needs a vision model.')],
    sandbox: [t('沙箱核验', 'Sandbox verification'), t('连接已安装核验镜像的服务器。', 'Connect a hub with the verifier image.')],
    native: [t('C/C++ 编译', 'C/C++ compilation'), t('需连接装有 Docker 核验镜像的服务器。离线可运行 Python 子集。', 'Requires a hub with the Docker verifier. A Python subset runs offline.')],
    audio: [t('复习播客', 'Review podcast'), audio],
    sync: [t('跨设备同步', 'Cross-device sync'), t('在同步中配置通道。', 'Configure an endpoint in Sync.')],
  }
  return <ul aria-label={t('能力就绪矩阵', 'Capability readiness')} className="om-readiness">
    {(Object.keys(rows) as (keyof typeof rows)[]).map(id => {
      const state = id === 'audio' && audio ? 'local_fallback' : readiness[id]
      const [tone, label] = labels[state]
      return <li key={id}>
        <div className="om-section-header">{rows[id][0]}<span className={'om-badge om-badge-' + tone}>{label}</span></div>
        {state !== 'ready' && <p>{rows[id][1]}</p>}
      </li>
    })}
  </ul>
}

type Usage = { prompt: number; completion: number; cached: number; reasoning: number; first_ms: number; duration_ms: number }

function DeviceUsage() {
  const { t, ui } = useLanguage()
  const [open, setOpen] = useState(false)
  const usage = useQuery({
    queryKey: ['device-usage'], enabled: open, gcTime: 0,
    queryFn: () => request<Usage[]>('/usage'),
  })
  const title = t('本机用量', 'Device usage')
  const records = usage.data
  const latest = records?.at(-1)
  return <details className="om-device-usage" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary><ChartNoAxesColumn aria-hidden/>{title}</summary>
    {usage.isError ? <p role="alert">{t('无法读取本机用量。', 'Cannot load usage on this device.')}</p>
      : !records ? <p>{t('正在读取…', 'Loading…')}</p>
      : !latest ? <p>{t('本机暂无用量记录。', 'No usage recorded on this device.')}</p>
      : <section aria-label={title}>
        <p>{t(`本机共 ${records.length} 条记录，仅含词元数和耗时。`,
          `${records.length} device record${records.length === 1 ? '' : 's'}. Only token counts and timings are stored.`)}</p>
        <dl>
          {([['prompt', t('输入词元', 'Input tokens')], ['completion', t('输出词元', 'Output tokens')],
            ['cached', t('缓存命中', 'Cached tokens')], ['reasoning', t('推理词元', 'Reasoning tokens')]] as const)
            .map(([key, label]) => <div key={key}><dt>{label}</dt>
              <dd>{records.reduce((sum, row) => sum + row[key], 0).toLocaleString(ui)}</dd>
            </div>)}
          <div><dt>{t('上次首词元耗时', 'Last time to first token')}</dt><dd>{latest.first_ms} ms</dd></div>
          <div><dt>{t('上次总耗时', 'Last duration')}</dt><dd>{latest.duration_ms} ms</dd></div>
        </dl>
      </section>}
  </details>
}

function Backups({ models, providers, changed }: Pick<Middleware, 'models' | 'providers'> & { changed: () => void }) {
  const { t } = useLanguage()
  const [rows, setRows] = useState(() => (models?.backups ?? []).map(b => ({ ...b, id: crypto.randomUUID() })))
  const add = useRef<HTMLButtonElement>(null)
  function move(index: number, offset: number, trigger: HTMLButtonElement) {
    const next = rows.slice()
    const [row] = next.splice(index, 1)
    if (offset) next.splice(index + offset, 0, row)
    flushSync(() => setRows(next))
    changed()
    if (!offset) add.current!.focus()
    else if (trigger.disabled) trigger.parentElement!.querySelector<HTMLButtonElement>('button:enabled')!.focus()
    else trigger.focus()
  }
  return <section className="vf-backups">
    <div className="om-setting-rows">
      <label>{t('推理耗尽额度时', 'When reasoning uses all output tokens')}
        <select name="recovery" defaultValue={models?.recovery ?? 'prompt'}>
          <option value="prompt">{t('提示直接作答，再试一次', 'Ask for a direct answer once')}</option>
          <option value="stop">{t('停止生成', 'Stop generating')}</option>
          <option value="increase_output_budget">{t('加倍额度，再试一次', 'Double the limit once')}</option>
        </select>
      </label>
    </div>
    <div className="om-section-header">
      <h2>{t('备用模型', 'Backup models')} <span>{rows.length}/4</span></h2>
      <button type="button" ref={add} disabled={rows.length === 4} onClick={() => {
        setRows([...rows, { id: crypto.randomUUID(), provider: '', model: '' }])
        changed()
      }}><Plus aria-hidden/>{t('添加备用模型', 'Add backup model')}</button>
    </div>
    <p>{t('仅在主模型输出前按顺序尝试本次授权的备用模型。', 'Try approved backups in order only before the first response token.')}</p>
    {rows.map(({ id, model, provider }, i) => <fieldset key={id}>
      <div className="om-section-header">
        <strong>{t('备用模型 ', 'Backup ')}{i + 1}</strong>
        <div className="flex gap-1">
          {([[-1, ArrowUp, t('上移备用模型 ' + (i + 1), 'Move backup ' + (i + 1) + ' up')],
             [1, ArrowDown, t('下移备用模型 ' + (i + 1), 'Move backup ' + (i + 1) + ' down')],
             [0, Trash2, t('移除备用模型 ', 'Remove backup ') + (i + 1)]] as const)
            .map(([offset, Icon, label]) => <button type="button" key={offset} aria-label={label} title={label}
              disabled={i + offset < 0 || i + offset >= rows.length} onClick={e => move(i, offset, e.currentTarget)}>
              <Icon size={16} aria-hidden />
            </button>)}
        </div>
      </div>
      <div className="om-preferences">
        <label>{t('备用地址', 'Backup URL')}
          {providers ? <select autoFocus={!provider} required name="backupURL" defaultValue={provider}>
            <option value="">{t('选择服务', 'Select provider')}</option>
            {providers.map(url => <option key={url}>{url}</option>)}
          </select> : <input type="url" name="backupURL" autoFocus={!provider} required defaultValue={provider}
            onChange={event => { event.currentTarget.closest('fieldset')!.querySelector<HTMLInputElement>('input[type=password]')!.value = '' }} />}
        </label>
        <label>{t('模型名称', 'Model name')}<input name="backupModel" pattern="\S+" required maxLength={200} defaultValue={model} /></label>
        {!providers && <label>{t('备用密钥', 'Backup key')}
          <input name="backupKey" type="password" autoComplete="new-password" placeholder={t('可选', 'Optional')} />
        </label>}
      </div>
    </fieldset>)}
  </section>
}

export function MiddlewareSettings({ space, page, openReadiness }: {
  space?: string; page: string; openReadiness: () => void
}) {
  const { t } = useLanguage()
  const remote = server && space
  const path = '/' + space + '/middleware'
  const cache = useQueryClient()
  const form = useRef<HTMLFormElement>(null)
  const secret = useRef<HTMLInputElement>(null)
  const query = useQuery<Middleware>({
    queryKey: ['middleware', space],
    queryFn: () => remote ? request<Middleware>(path) : localSettings(),
  })
  const index = useQuery({
    enabled: !!space, queryKey: ['retrieval',space], queryFn: () => request<Retrieval>('/' + space + '/retrieval'), gcTime: 0,
  })
  const save = useMutation({
    networkMode: 'always',
    gcTime: 0,
    mutationFn: async (remove: boolean) => {
      if (remove) return removeProvider()
      const data = new FormData(form.current!)
      const field = (id: string) => String(data.get(id)).trim()
      const urls = data.getAll('backupURL')
      const models = {
        main: field('main'), task: field('task'), embedding: field('embedding') || null,
        recovery: field('recovery') as Models['recovery'],
        backups: data.getAll('backupModel').map((model, i) => ({ provider: String(urls[i]), model: String(model) })),
      } satisfies Models
      if (remote) await request(path, 'PUT', models)
      else await saveProvider(field('address'), field('secret'), models, data.getAll('backupKey').map(String))
    },
    onSuccess: async () => {
      form.current?.querySelectorAll<HTMLInputElement>('input[type=password]').forEach(input => { input.value = '' })
      await query.refetch()
      await cache.invalidateQueries({ queryKey: ['retrieval'] })
      await cache.invalidateQueries({ queryKey: ['space'] })
    },
  })
  if (query.isPending) return <p>{t('检查能力中…', 'Checking capabilities…')}</p>
  if (query.isError) return <p role="alert">{t('无法读取配置。', 'Cannot load settings.')} <button onClick={() => query.refetch()}>{t('重试', 'Retry')}</button></p>
  const { provider, models, editable } = query.data
  const readiness = { ...query.data.readiness }
  if (index.data?.active.provider === 'openai' || index.data?.active.backend === 'qdrant')
    readiness.vector = index.data.index_health === 'ready' ? 'ready' : 'local_fallback'
  const blocked = Object.values(readiness).filter(item => item === 'blocked').length
  return (
    <>
      {page === 'general' && <button className="om-readiness-link" onClick={openReadiness}>
        {t('服务状态', 'Service status')}
        <span className={'om-badge om-badge-' + (blocked ? 'warn' : 'ok')}>
          {blocked ? t(`${blocked} 项未就绪`, `${blocked} blocked`) : t('可用', 'Available')}
        </span>
        <ChevronRight aria-hidden/>
      </button>}
      <div className="om-models" hidden={page !== 'models'}>
        {remote && <p>{t('服务器管理密钥', 'Hub-managed credentials')} · {provider || t('尚未配置', 'Not configured')}</p>}
        {!editable && models && <p>{models.main} / {models.task}</p>}
        {editable && (
          <form key={JSON.stringify([space, provider, models])} ref={form} autoComplete="off" onChange={() => save.reset()}
            onSubmit={event => { event.preventDefault(); save.mutate(false) }}>
            <fieldset disabled={save.isPending} aria-label={t('模型服务', 'Model provider')}>
              {!remote && <>
                <div className="om-preferences">
                  <label>{t('服务地址', 'Provider URL')}
                    <input name="address" type="url" required onChange={() => { secret.current!.value = '' }} defaultValue={provider ?? ''} />
                  </label>
                  <label>{t('API 密钥', 'API key')}
                    <input ref={secret} name="secret" type="password" autoComplete="new-password"
                      placeholder={provider ? t('地址不变时留空复用', 'Leave blank to reuse at same URL') : t('可选', 'Optional')} />
                  </label>
                </div>
                <p>{t('密钥仅保存在此设备，同一服务的模型共用。请使用支持跨域访问的可信服务。', 'The key stays on this device and is shared by models at this URL. Use a trusted provider with CORS enabled.')}</p>
              </>}
              <div className="om-preferences om-model-names">
                <label>{t('主模型', 'Main model')}<input required pattern="\S+" name="main" maxLength={200} defaultValue={models?.main} /></label>
                <label>{t('任务模型', 'Task model')}<input required pattern="\S+" name="task" maxLength={200} defaultValue={models?.task} /></label>
                <label>{t('嵌入模型', 'Embedding model')}<input pattern="\S+" name="embedding" maxLength={200} defaultValue={models?.embedding ?? ''} placeholder={t('可选', 'Optional')} /></label>
              </div>
              <Backups models={models} providers={query.data.providers} changed={save.reset} />
              <p>{t('检查只向所填服务发送测试文本，可能产生费用。', 'Checks send only test text to the listed providers and may incur charges.')}</p>
              <div className="flex gap-2 flex-wrap my-2">
                <button className="om-settings-submit">{save.isPending ? t('正在检查…', 'Checking…') : t('检查并保存', 'Check and save')}</button>
                {!remote && provider && <button type="button" onClick={() => save.mutate(true)}>{t('移除服务', 'Remove provider')}</button>}
              </div>
            </fieldset>
            {save.isError && <p role="alert">{t('未保存。请检查本机存储、HTTPS 地址、密钥和模型名称。', 'Not saved. Check device storage, HTTPS address, key and model names.')}</p>}
            {save.isSuccess && <p role="status">{save.variables ? t('已移除服务。', 'Provider removed.') : t('连接成功，已保存。', 'Connected and saved.')}</p>}
          </form>
        )}
        {index.isError && <p role="alert">{t('无法读取索引。', 'Cannot read the index.')}</p>}
        {space && index.data && <RetrievalSettings key={space} space={space} data={index.data} />}
        {!server && <DeviceUsage />}
      </div>
      {page === 'readiness' && <ReadinessMatrix readiness={readiness} audio_languages={query.data.audio_languages} />}
    </>
  )
}
