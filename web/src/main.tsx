import { QueryClient, QueryClientProvider, useMutation, useQuery } from '@tanstack/react-query'
import { createRootRoute, createRoute, createRouter, RouterProvider } from '@tanstack/react-router'
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CircleCheck,
  CircleDashed,
  Library,
  List,
  Plus,
  SlidersHorizontal,
  X,
} from 'lucide-react'
import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { AccessDenied, request, type Action, type Space, type Workbench } from './api'
import { Connection } from './Connection'
import { Conventions } from './Conventions'
import { localDraft, practiceSelection, removeDrafts, server, storageUnavailable } from './storage'
import { Materials, Remove } from './Materials'
import { Reading } from './Reading'
import { Quiz } from './Quiz'
import { Results } from './Results'
import { Practice } from './Practice'
import { Sprint, SprintClock } from './Sprint'
import { Queue } from './Queue'
import { Consent, Tutor } from './Tutor'
import './styles.css'

const client = new QueryClient({ defaultOptions: { queries: { retry: false, networkMode: 'always' } } })
const root = createRootRoute()
const route = createRoute({
  getParentRoute: () => root,
  path: '/',
  validateSearch: (search: Record<string, unknown>) => ({
    space: typeof search.space === 'string' ? search.space : undefined,
  }),
  component: App,
})
const router = createRouter({ routeTree: root.addChildren([route]) })

const modes = {
  learn_then_test: '先学后测',
  direct_test: '直接测',
  practice_one_by_one: '练一题看一题',
}

function Scope({ space }: { space: Workbench }) {
  return (
    <header>
      <div className="scope">
        <div className="brand">
          <BookOpen aria-hidden />
          OpenMind
        </div>
        <div className="subject">
          <span>{space.subject}</span>
          <strong>{space.chapter}</strong>
          <span className="badge">{modes[space.study_mode]}</span>
          {space.sprint && (
            <span className="badge">
              {space.sprint.brief ? '单卡' : space.sprint.minutes ? space.sprint.minutes + ' 分钟' : '冲刺'}
            </span>
          )}
        </div>
        <ul className="coverage" aria-label="学科覆盖范围">
          {Object.entries(space.coverage).map(([name, chapters]) => {
            const count = chapters.filter((c) => space.available_chapters?.includes(c)).length
            const complete = count > 0 && count === chapters.length
            return (
              <li key={name} className={complete ? 'included' : ''}>
                {complete ? <CircleCheck aria-hidden /> : <CircleDashed aria-hidden />}
                <span className={complete || !chapters.length ? 'sr-only' : ''}>
                  {complete ? '已覆盖' : count ? '部分覆盖' : '未覆盖'}
                </span>
                <span>
                  {name}
                  {chapters.length ? ' · ' + chapters.join('、') : ''}
                </span>
              </li>
            )
          })}
        </ul>
      </div>
    </header>
  )
}

function ScopeEditor({
  space,
  pending,
  study,
}: {
  space: Workbench
  pending: boolean
  study: (action: Action) => void
}) {
  const [units, setUnits] = useState(() =>
    Object.entries(space.coverage).map(([name, chapters]) => ({ name, chapters: chapters.join('\n') })),
  )
  const [error, setError] = useState('')
  return (
    <details className="scope-editor">
      <summary>调整学习范围</summary>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          const coverage = Object.fromEntries(
            units.map(({ name, chapters }) => [
              name.trim(),
              chapters
                .split('\n')
                .map((chapter) => chapter.trim())
                .filter(Boolean),
            ]),
          )
          if (Object.keys(coverage).length !== units.length) {
            setError('请为各单元填写不同的名称。')
            return
          }
          setError('')
          study({ coverage })
        }}
      >
        <p>每行一章，需保留当前章节「{space.chapter}」。章节留空表示暂未覆盖。</p>
        {units.map((unit, i) => (
          <fieldset key={i}>
            <label>
              单元名称 {i + 1}
              <input
                required
                maxLength={80}
                pattern=".*\S.*"
                value={unit.name}
                onChange={(e) =>
                  setUnits(units.map((u, j) => (j === i ? { ...unit, name: e.target.value } : u)))
                }
              />
            </label>
            <label>
              所含章节 {i + 1}
              <textarea
                rows={2}
                value={unit.chapters}
                onChange={(e) =>
                  setUnits(units.map((u, j) => (j === i ? { ...unit, chapters: e.target.value } : u)))
                }
              />
            </label>
            {units.length > 1 && (
              <button type="button" onClick={() => setUnits(units.filter((_, j) => i !== j))}>
                移除单元 {i + 1}
              </button>
            )}
          </fieldset>
        ))}
        <button type="button" onClick={() => setUnits([...units, { name: '', chapters: '' }])}>
          添加单元
        </button>
        <button className="primary" disabled={pending}>
          保存学习范围
        </button>
        {error && <p role="alert">{error}</p>}
      </form>
    </details>
  )
}

function SpacePicker({ id, catalog }: { id: string; catalog: Space[] }) {
  const navigate = route.useNavigate()
  const open = (space: string) => navigate({ search: { space } })
  const [creating, setCreating] = useState(!id)
  const create = useMutation({
    mutationFn: (scope: FormData) => request<Workbench>('', 'POST', Object.fromEntries(scope)),
    onSuccess: async (space) => {
      client.setQueryData(['space', space.id], space)
      await client.invalidateQueries({ queryKey: ['spaces'] })
      await open(space.id)
    },
  })
  return (
    <section className="picker">
      <div className="flex justify-between items-center">
        <h2>
          <Library aria-hidden />
          学习空间
        </h2>
        <button
          aria-label={creating ? '取消新建' : '新建空间'}
          hidden={!id}
          aria-expanded={creating}
          onClick={() => setCreating(!creating)}
          disabled={create.isPending}
        >
          {creating ? <X /> : <Plus />}
        </button>
      </div>
      <select
        aria-label="切换学习空间"
        hidden={!id}
        value={id}
        onChange={(e) => open(e.target.value)}
        disabled={create.isPending}
      >
        {catalog.map((item) => (
          <option key={item.id} value={item.id}>
            {item.subject} · {item.chapter}
          </option>
        ))}
      </select>
      {creating && (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            create.mutate(new FormData(e.currentTarget))
          }}
        >
          <label>
            学科名称
            <input name="subject" placeholder="例如 数学一" required maxLength={32} pattern=".*\S.*" />
          </label>
          <label>
            当前章节
            <input name="chapter" placeholder="例如 极限" required maxLength={80} pattern=".*\S.*" />
          </label>
          <button className="primary" disabled={create.isPending}>
            创建并进入
          </button>
          {create.error && <p role="alert">{create.error.message}</p>}
        </form>
      )}
    </section>
  )
}

function Chapter({ space, catalog }: { space: Workbench; catalog: Space[] }) {
  const { position, cards, questions } = space
  const { mutate, isPending, error } = useMutation({
    mutationKey: ['study', space.id],
    networkMode: 'always',
    mutationFn: async (action: Action) => {
      if ('selection' in action) {
        await practiceSelection(space.id, action.practice_token, action.selection).catch(() => {
          throw new Error('本机存储不可用。请保留页面并重试。')
        })
      }
      const updated = await request<Workbench>('/' + space.id, 'PATCH', action)
      if ('practice_token' in action && !('hint' in action))
        await practiceSelection(space.id, action.practice_token, null).catch(() => {})
      return updated
    },
    onSuccess: (updated) => client.setQueryData(['space', updated.id], updated),
    onError: (_, action) => {
      if ('start_sprint' in action) void client.invalidateQueries({ queryKey: ['space', space.id] })
    },
  })
  const card = cards[position]
  const sources = cards.map(({ citation }) => [citation?.document_id, citation?.page])
  return (
    <>
      <aside className="panel settings" aria-label="学习设置">
        <SpacePicker id={space.id} catalog={catalog} />
        <Connection />
        {!space.sprint && (
          <ScopeEditor
            key={JSON.stringify(space.coverage)}
            space={space}
            pending={isPending}
            study={mutate}
          />
        )}
        {space.sprint ? (
          <section className="sprint">
            <strong>
              {space.sprint.brief
                ? '单卡练习'
                : space.sprint.minutes
                  ? '冲刺中 · ' + space.sprint.minutes + ' 分钟'
                  : '按优先级冲刺'}
            </strong>
            {space.sprint.minutes && <SprintClock space={space} />}
            <p>原进度已保留，时间到后不会自动交卷。</p>
            <button disabled={isPending} onClick={() => mutate({ end_sprint: true })}>
              退出冲刺
            </button>
          </section>
        ) : (
          <>
            <h2>
              <SlidersHorizontal aria-hidden />
              学习模式
            </h2>
            <div className="mode" role="group" aria-label="学习模式">
              {(Object.keys(modes) as Workbench['study_mode'][]).map((mode) => (
                <button
                  key={mode}
                  aria-pressed={mode === space.study_mode}
                  disabled={isPending}
                  onClick={() => mutate({ study_mode: mode })}
                >
                  {modes[mode]}
                </button>
              ))}
            </div>
            <p>
              {space.reading_only
                ? '本空间暂无已核验题。可先回看学习范围内的资料。'
                : space.study_mode === 'learn_then_test'
                  ? '先读完讲解，再统一测验。'
                  : space.study_mode === 'direct_test'
                    ? '直接进入本章测验。'
                    : '每次只练一题，提交后核对解析。'}
            </p>
            {(!space.reading_only || card) && (
              <Sprint
                key={JSON.stringify([space.coverage, sources])}
                space={space}
                study={mutate}
                pending={isPending}
              />
            )}
            {card && (
              <nav
                className={space.reading_only ? 'outline-chapter sources' : 'outline-chapter'}
                aria-label="本章目录"
              >
                <h2>
                  <List aria-hidden />
                  本章目录
                </h2>
                {cards.map(({ topic }, index) => (
                  <button
                    key={topic}
                    disabled={isPending}
                    aria-current={position === index ? 'step' : undefined}
                    onClick={() => mutate({ position: index })}
                  >
                    <span aria-hidden>{index + 1}</span>
                    {topic}
                  </button>
                ))}
              </nav>
            )}
          </>
        )}
        {(space.tutor_available || space.outbound_consent) && <Consent space={space} />}
        <Remove
          type="学习记录"
          name={space.subject + ' · ' + space.chapter}
          path={'/' + space.id + '/history'}
          onRemoved={() => client.invalidateQueries({ queryKey: ['space', space.id] })}
        />
        <Remove
          type="空间"
          name={space.subject + ' · ' + space.chapter}
          path={'/' + space.id}
          onRemoved={async () => {
            await removeDrafts((id) => id === space.id).catch(() => {})
            window.location.replace('/')
          }}
        />
      </aside>
      {space.draft && (
        <Quiz
          key={space.draft.batch_token}
          space={space}
          pending={isPending}
          study={mutate}
        />
      )}
      {space.result && !space.sprint ? (
        <Results space={space} result={space.result} pending={isPending} study={mutate} />
      ) : space.practice || (!space.reading_only && space.candidate_topics?.length) ? (
        <>
          {space.practice && (
            <Practice
              key={space.practice.batch_token}
              card={space.practice}
              space={space}
              pending={isPending}
              study={mutate}
            />
          )}
          {!space.reading_only && (
            <nav className="panel question-index" aria-label="单题练习">
              <h2>{space.sprint ? '冲刺队列' : '本章练习'}</h2>
              {(space.sprint?.covered ?? space.recommendations).map(({ topic, minutes, reason }) => (
                <button
                  className="flex-col"
                  key={topic}
                  disabled={isPending || space.sprint_done.includes(topic)}
                  aria-label={'练习 · ' + topic}
                  onClick={() => mutate({ practice: topic, round_token: space.practice?.round_token ?? space.id })}
                >
                  <span>
                    {topic} · {minutes} 分钟
                  </span>
                  <small>{space.sprint_done.includes(topic) ? '已记录' : reason}</small>
                </button>
              ))}
              {space.candidate_topics.map((topic) => (
                <button
                  key={topic}
                  disabled={isPending}
                  onClick={() => mutate({ practice: topic, round_token: space.id })}
                >
                  AI 变式 · {topic}
                </button>
              ))}
              {space.sprint && (
                <>
                  {space.sprint.review_minutes > 0 && <p>留 {space.sprint.review_minutes} 分钟复盘。</p>}
                  <h3>本轮未覆盖</h3>
                  {space.sprint.deferred.map(({ topic, reason }) => (
                    <p key={topic}>
                      {topic} · {reason}
                    </p>
                  ))}
                </>
              )}
            </nav>
          )}
        </>
      ) : space.draft ? null : (
        <article className="panel" aria-label="学习区">
          {space.conflict && <Conventions conflict={space.conflict} pending={isPending} study={mutate} />}
          {!card && !questions.length && (
            <>
              <h1>{space.chapter}</h1>
              <p>{space.study_mode === 'learn_then_test' ? '本章暂无讲解卡' : '本章暂无题目'}</p>
            </>
          )}
          {card && (
            <>
              <div className="eyebrow">
                {space.reading_only ? '资料回看' : '本章精读'} · 第 {position + 1} / {cards.length} 张
              </div>
              <h1 aria-live="polite">{card.title}</h1>
              <p className="whitespace-pre-line">{card.body}</p>
              {card.comparison ? (
                <table className="comparison">
                  <caption>{card.formula}</caption>
                  <thead>
                    <tr>
                      <th>结构</th>
                      <th>规则</th>
                      <th>取出顺序</th>
                    </tr>
                  </thead>
                  <tbody>
                    {card.comparison.map(([name, rule, order]) => (
                      <tr key={name}>
                        <th scope="row">{name}</th>
                        <td>{rule}</td>
                        <td>
                          {[...order].map((letter) => (
                            <span key={letter}>{letter}</span>
                          ))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                card.formula && (
                  <section className="formula" aria-label="公式" tabIndex={0}>
                    {card.formula}
                  </section>
                )
              )}
              {card.citation && (
                <Reading
                  key={card.topic + '-' + space.conflict?.active}
                  citation={card.citation}
                  url={space.reading_only ? undefined : `/${space.id}/steps/${position}`}
                />
              )}
              {space.quiz_pending && (
                <button
                  className="primary my-4"
                  disabled={isPending}
                  onClick={() => mutate({ study_mode: 'direct_test' })}
                >
                  继续本章测验
                </button>
              )}
              <nav className="flex justify-between gap-2" aria-label="讲解卡">
                <button
                  disabled={isPending || position === 0}
                  onClick={() => mutate({ position: position - 1 })}
                >
                  <ArrowLeft aria-hidden />
                  上一张
                </button>
                {position < cards.length - 1 ? (
                  <button
                    disabled={isPending}
                    className="primary"
                    onClick={() => mutate({ position: position + 1 })}
                  >
                    下一张
                    <ArrowRight aria-hidden />
                  </button>
                ) : space.reading_only || space.quiz_pending ? (
                  <span className="eyebrow">已到最后一张</span>
                ) : (
                  <button
                    disabled={isPending}
                    className="primary"
                    onClick={() => mutate({ confirm_walkthrough: true })}
                  >
                    学完本章，开始测验
                  </button>
                )}
              </nav>
            </>
          )}
          {!space.sprint && <Materials workbench={space} />}
        </article>
      )}
      {error && <p role="alert">{error.message}</p>}
      {card?.diagram_type === 'circular_queue' && space.diagram && !space.sprint && (
        <Queue key={space.conflict?.active} {...space.diagram} />
      )}
      {card?.citation && space.reading_only && (
        <aside className="panel question-index" aria-label="学习记录">
          <h2>学习记录</h2>
          <strong>
            {card.citation.document} · 第 {card.citation.page} 页
          </strong>
          <p>
            阅读位置 · 第 {position + 1} / {cards.length} 张
          </p>
          {!space.practice && <p>待补题 · 回看原文不计独立复测。</p>}
          {!space.practice && !space.sprint && (
            space.candidate_topics.includes(card.topic) ? (
              <button
                autoFocus
                disabled={isPending}
                onClick={() => mutate({ practice: card.topic, round_token: space.id })}
              >
                继续本页练习
              </button>
            ) : space.tutor_available && <Tutor key={card.topic} space={space} topic={card.topic} />
          )}
          {space.sprint && (
            <>
              <h3>本轮未覆盖</h3>
              {space.sprint.deferred.map(({ topic, reason }) => (
                <p key={topic}>
                  {topic} · {reason}
                </p>
              ))}
            </>
          )}
        </aside>
      )}
    </>
  )
}

function App() {
  const [ready, setReady] = useState(!!server)
  if (!ready)
    return (
      <main className="panel m-auto w-full max-w-lg">
        <h1>连接 OpenMind</h1>
        {storageUnavailable && <p role="alert">无法读取本机连接设置，请确认服务器地址后重试。</p>}
        <Connection open onReady={() => setReady(true)} />
      </main>
    )
  return (
    <>
      {storageUnavailable && (
        <p className="bg-orange-50 p-2 text-sm wrap-anywhere">本次临时连接 {server}，请在离开前确认作答已保存。</p>
      )}
      <Workspace />
    </>
  )
}

function Workspace() {
  const catalog = useQuery({
    queryKey: ['spaces'],
    queryFn: async () => {
      const spaces = await request<Space[]>('')
      const ids = new Set(spaces.map(({ id }) => id))
      await removeDrafts((id) => !ids.has(id)).catch(() => {})
      return spaces
    },
  })
  const selected = route.useSearch().space
  const id = selected ? catalog.data?.find((item) => item.id === selected)?.id : catalog.data?.[0]?.id
  const study = useQuery({
    queryKey: ['space', id],
    queryFn: () => request<Workbench>('/' + id),
    enabled: !!id,
    gcTime: 0,
  })
  const error = catalog.error ?? study.error
  const offline = useQuery({
    queryKey: ['offline', selected],
    gcTime: 0,
    enabled: !!error && !(error instanceof AccessDenied) && !study.data,
    queryFn: async () =>
      (await localDraft(selected ?? '00000000-0000-4000-8000-000000000408'))?.space ?? null,
  })
  if (offline.isLoading) return <p role="status">正在恢复本机草稿…</p>
  const space = study.data ?? (error && offline.data)
  if (!error && !selected && catalog.data?.length === 0)
    return (
      <main className="panel m-auto w-full max-w-lg">
        <h1>新建学习空间</h1>
        <SpacePicker id="" catalog={[]} />
        <Connection />
      </main>
    )
  if ((error && !space) || (catalog.data && !id))
    return (
      <main className="panel m-auto w-full max-w-lg">
        <p role="alert">
          {error instanceof AccessDenied
            ? error.message
            : error ? '无法打开学习空间，请检查连接后重试。' : '学习空间不存在'}
        </p>
        <Connection open={!!error} />
        <a className="inline-block mt-4 underline" href="/">
          返回学习空间
        </a>
      </main>
    )
  if (!space) return <p role="status">正在打开学习空间…</p>
  return (
    <>
      <Scope space={space} />
      <main>
        <div className="workbench">
          {error && <p role="alert">离线作答中，连接恢复后可重试保存。</p>}
          <Chapter key={space.id} space={space} catalog={catalog.data ?? [space]} />
        </div>
      </main>
    </>
  )
}

createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={client}>
    <RouterProvider router={router} />
  </QueryClientProvider>,
)
