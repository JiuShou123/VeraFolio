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
import { request, type Action, type Space, type Workbench } from './api'
import { Reading } from './Reading'
import { Materials, Remove } from './Materials'
import { Queue } from './Queue'
import './styles.css'

const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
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
          <span className="badge">{space.study_mode === 'learn_then_test' ? '先学后测' : '直接测'}</span>
        </div>
        {Object.keys(space.coverage).length > 1 && (
          <ul className="coverage" aria-label="学科覆盖范围">
            {Object.entries(space.coverage).map(([name, chapters]) => (
              <li key={name} className={chapters.length ? 'included' : ''}>
                {chapters.length ? <CircleCheck aria-hidden /> : <CircleDashed aria-hidden />}
                <span className="sr-only">{chapters.length ? '已覆盖' : '未覆盖'}</span>
                {name}
              </li>
            ))}
          </ul>
        )}
      </div>
    </header>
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
    mutationFn: (action: Action) => request<Workbench>('/' + space.id, 'PATCH', action),
    onSuccess: (updated) => client.setQueryData(['space', updated.id], updated),
  })
  const card = cards[position]
  return (
    <>
      <aside className="panel settings" aria-label="学习设置">
        <SpacePicker id={space.id} catalog={catalog} />
        <h2>
          <SlidersHorizontal aria-hidden />
          学习模式
        </h2>
        <div className="mode" role="group" aria-label="学习模式">
          {(['learn_then_test', 'direct_test'] as const).map((mode) => (
            <button
              key={mode}
              aria-pressed={mode === space.study_mode}
              disabled={isPending}
              onClick={() => mutate({ study_mode: mode })}
            >
              {mode === 'learn_then_test' ? '先学后测' : '直接测'}
            </button>
          ))}
        </div>
        <p>{space.study_mode === 'learn_then_test' ? '先读完讲解，再统一测验。' : '直接进入本章测验。'}</p>
        {card && (
          <nav className="outline-chapter" aria-label="本章目录">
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
        <Remove
          type="空间"
          name={space.subject + ' · ' + space.chapter}
          path={'/' + space.id}
          onRemoved={() => window.location.replace('/')}
        />
      </aside>
      {questions.length > 0 && (
        <nav className="panel question-index" aria-label="测验题号">
          <h2>
            <List aria-hidden />
            测验题号
          </h2>
          <div>
            {questions.map(({ id }, index) => (
              <a key={id} aria-label={`第 ${index + 1} 题`} href={'#' + id}>
                {index + 1}
              </a>
            ))}
          </div>
        </nav>
      )}
      <article className="panel" aria-label="学习区">
        {!card && !questions.length && (
          <>
            <h1>{space.chapter}</h1>
            <p>{space.study_mode === 'learn_then_test' ? '本章暂无讲解卡' : '本章暂无题目'}</p>
          </>
        )}
        {card && (
          <>
            <div className="eyebrow">
              本章精读 · 第 {position + 1} / {cards.length} 张
            </div>
            <h1 aria-live="polite">{card.title}</h1>
            <p>{card.body}</p>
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
              <div className="formula">{card.formula}</div>
            )}
            <Reading
              key={position}
              citation={card.citation}
              url={`/api/spaces/${space.id}/steps/${position}`}
            />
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
        {questions.length > 0 && (
          <>
            <div className="flex items-center justify-between gap-2">
              <div className="eyebrow">单项选择 · {questions.length} 题</div>
              <button onClick={() => mutate({ study_mode: 'learn_then_test' })} disabled={isPending}>
                回到讲解
              </button>
            </div>
            <h1>章节测验</h1>
            {questions.map(({ id, prompt, options }, index) => (
              <fieldset className="question" key={id} id={id} tabIndex={-1}>
                <legend>
                  {index + 1}. {prompt}
                </legend>
                {options.map((option, i) => (
                  <label key={option}>
                    <input type="radio" name={id} value={i} />
                    {'ABCD'[i]} · {option}
                  </label>
                ))}
              </fieldset>
            ))}
          </>
        )}
        {error && <p role="alert">{error.message}</p>}
        {!questions.length && <Materials space={space.id} />}
      </article>
      {card && <Queue />}
    </>
  )
}

function App() {
  const catalog = useQuery({ queryKey: ['spaces'], queryFn: () => request<Space[]>('') })
  const selected = route.useSearch().space
  const id = selected ? catalog.data?.find((item) => item.id === selected)?.id : catalog.data?.[0]?.id
  const study = useQuery({
    queryKey: ['space', id],
    queryFn: () => request<Workbench>('/' + id),
    enabled: !!id,
  })
  const space = study.data
  const error = catalog.error ?? study.error
  if (!error && !selected && catalog.data?.length === 0)
    return (
      <main className="panel m-auto w-full max-w-lg">
        <h1>新建学习空间</h1>
        <SpacePicker id="" catalog={[]} />
      </main>
    )
  if (error || (catalog.data && !id))
    return (
      <main className="panel m-auto">
        <p role="alert">{error ? '无法打开学习空间，请检查连接后重试。' : '学习空间不存在'}</p>
        <a className="inline-block mt-4 underline" href="/">
          返回学习空间
        </a>
      </main>
    )
  if (!space || !catalog.data) return <p role="status">正在打开学习空间…</p>
  return (
    <>
      <Scope space={space} />
      <main>
        <div className="workbench">
          <Chapter key={space.id} space={space} catalog={catalog.data} />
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
