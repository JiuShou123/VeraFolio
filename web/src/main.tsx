import { onlineManager, QueryClient, QueryClientProvider, useIsMutating, useMutation, useQuery } from '@tanstack/react-query'
import { createRootRoute, createRoute, createRouter, RouterProvider } from '@tanstack/react-router'
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  CircleCheck,
  CircleDashed,
  List,
  PanelLeft,
  PanelRight,
  Plus,
  Settings,
  X,
  Zap,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { AccessDenied, request, type Action, type Space, type Workbench } from './api'
import { Connection } from './Connection'
import { Conventions } from './Conventions'
import {
  localDraft,
  localReview,
  practiceSelection,
  removeDrafts,
  retainQuestions,
  server,
  storageUnavailable,
  webOrigin,
} from './storage'
import { Materials, QuestionEntry, Remove } from './Materials'
import { CitedPage, Reading } from './Reading'
import { Quiz } from './Quiz'
import { masteryBadgeClass, masteryLabels, PersonalHistory, ResultsLedger, ResultsReview } from './Results'
import { Practice } from './Practice'
import { Sprint, SprintClock } from './Sprint'
import { Queue } from './Queue'
import { Consent, Tutor } from './Tutor'
import { Privacy } from './Privacy'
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
  practice_one_by_one: '逐题练',
}

const rightTabs = [
  { id: 'evidence', label: '证据与图示' },
  { id: 'ledger', label: '掌握账本' },
  { id: 'privacy', label: '模型与隐私' },
] as const
type RightTab = (typeof rightTabs)[number]['id']

const mobilePanes = [
  { id: 'left', label: '资料与目录' },
  { id: 'center', label: '学习主区' },
  { id: 'right', label: '证据与账本' },
] as const
type MobilePane = (typeof mobilePanes)[number]['id']

function useIsDesktop() {
  const [desktop, setDesktop] = useState(() => window.matchMedia('(min-width: 1100px)').matches)
  useEffect(() => {
    const query = window.matchMedia('(min-width: 1100px)')
    const onChange = () => setDesktop(query.matches)
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [])
  return desktop
}

function BrandMark() {
  return (
    <svg className="om-brand-mark" viewBox="0 0 28 28" fill="none" aria-hidden="true">
      <rect x="2" y="2" width="24" height="24" rx="6" fill="var(--btn-primary-bg)" />
      <path
        d="M8.5 18.5V9.5L14 14.5L19.5 9.5V18.5"
        stroke="var(--btn-primary-fg)"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="14" cy="8.5" r="1.5" fill="var(--accent-on-dark)" />
    </svg>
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
    <details className="om-scope-editor">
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
        <p className="om-muted-note">每行一章，需保留当前章节「{space.chapter}」。章节留空表示暂未覆盖。</p>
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
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setUnits([...units, { name: '', chapters: '' }])}>
            添加单元
          </button>
          <button className="primary" disabled={pending}>
            保存学习范围
          </button>
        </div>
        {error && <p role="alert">{error}</p>}
      </form>
    </details>
  )
}

const createSpaceKey = ['create-space']

function SpaceCreateForm({ onCancel }: { onCancel?: () => void }) {
  const navigate = route.useNavigate()
  const create = useMutation({
    mutationKey: createSpaceKey,
    networkMode: 'always',
    mutationFn: (scope: FormData) => request<Workbench>('', 'POST', Object.fromEntries(scope)),
    onSuccess: async (space) => {
      client.setQueryData(['space', space.id], space)
      await client.invalidateQueries({ queryKey: ['spaces'] })
    },
  })
  return (
    <form
      className="om-new-space-form"
      onSubmit={(e) => {
        e.preventDefault()
        if (client.isMutating({ mutationKey: createSpaceKey })) return
        create.mutate(new FormData(e.currentTarget), {
          // A late reply must not redirect someone who has left this space.
          onSuccess: (space) => void navigate({ search: { space: space.id } }),
        })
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
      <div className="flex flex-wrap gap-2">
        {onCancel && (
          <button type="button" disabled={create.isPending} onClick={onCancel}>
            取消新建
          </button>
        )}
        <button className="primary" disabled={create.isPending}>
          创建并进入
        </button>
      </div>
      {create.error && (
        <p role="alert" className="w-full">
          {create.error.message}
        </p>
      )}
    </form>
  )
}

function isLocalServer(address: string) {
  try {
    const { hostname } = new URL(address)
    return hostname === '127.0.0.1' || hostname === 'localhost' || hostname === '[::1]' || hostname === '::1'
  } catch {
    return false
  }
}

function Chapter({
  space,
  catalog,
  offlineError,
}: {
  space: Workbench
  catalog: Space[]
  offlineError: Error | null
}) {
  const navigate = route.useNavigate()
  const isDesktop = useIsDesktop()
  const [sourceRefresh, setSourceRefresh] = useState<'pending' | 'history' | 'materials'>()
  async function refreshWorkspace(change: 'history' | 'materials', document?: string, excluded?: number[]) {
    // A failed refetch keeps React Query's previous data, including withdrawn passages.
    setSourceRefresh('pending')
    try {
      await localReview(space.id, null).catch(() => {})
      const quiz = space.paused_quiz
      if (quiz && document) {
        const pages = Object.fromEntries(Object.entries(quiz.pages).filter(
          ([, [source, page]]) => source !== document || (excluded && !excluded.includes(page)),
        ))
        await retainQuestions(space.id, quiz.batch_token, { ...quiz, pages }).catch(() => {})
      }
      await Promise.all([
        change === 'materials' &&
          client.invalidateQueries({ queryKey: ['documents', space.id] }, { throwOnError: true }),
        client.invalidateQueries({ queryKey: ['space', space.id] }, { throwOnError: true }),
      ])
      const refreshed = client.getQueryData<Workbench>(['space', space.id])
      if (quiz && refreshed)
        await retainQuestions(space.id, quiz.batch_token, refreshed.paused_quiz).catch(() => {})
      setSourceRefresh(undefined)
    } catch {
      setSourceRefresh(change)
    }
  }
  const { position, cards, questions } = space
  const readingMaterials = space.material_space && (space.reading_only || cards.length > 0)
  const card = sourceRefresh ? undefined : cards[position]
  const stageKey = space.sprint
    ? 'sprint'
    : space.draft
      ? 'draft'
      : space.result
        ? 'result'
        : space.practice || (!readingMaterials && space.candidate_topics?.length)
          ? 'practice'
          : space.material_space && cards[position]
            ? 'reading'
            : 'walkthrough'
  const defaultTab = stageKey === 'draft' || stageKey === 'walkthrough' ? 'evidence' : 'ledger'
  const showPracticeQueue = !readingMaterials && (stageKey === 'practice' || stageKey === 'sprint')
  const result = stageKey === 'result' ? space.result : null
  const showSources = stageKey !== 'sprint' && stageKey !== 'draft'
  const showReading = showSources && !result && !space.practice

  const [leftCollapsed, setLeftCollapsed] = useState(false)
  const [rightCollapsed, setRightCollapsed] = useState(false)
  const [activeTopPanel, setActiveTopPanel] = useState<'scope' | 'create' | 'sprint' | null>(null)
  const [rightTab, setRightTab] = useState<RightTab>(defaultTab)
  const [mobilePane, setMobilePane] = useState<MobilePane>('center')
  const [sheetHost, setSheetHost] = useState<HTMLDivElement | null>(null)
  const [previewHost, setPreviewHost] = useState<HTMLDivElement | null>(null)
  const [previewToken, setPreviewToken] = useState<string>()
  const [syncHost, setSyncHost] = useState<HTMLDivElement | null>(null)
  const [online, setOnline] = useState(onlineManager.isOnline())
  useEffect(() => onlineManager.subscribe(setOnline), [])
  const [focusSummary, setFocusSummary] = useState(false)
  const [scrollTarget, setScrollTarget] = useState<string | null>(null)
  const rightTabRefs = useRef<(HTMLButtonElement | null)[]>([])
  const sprintBarRef = useRef<HTMLElement>(null)
  const prevStage = useRef(stageKey)

  const creatingSpace = activeTopPanel === 'create'
  const creating = useIsMutating({ mutationKey: createSpaceKey }) > 0
  const scopeOpen = activeTopPanel === 'scope'
  const sprintOpen = activeTopPanel === 'sprint'
  const toggleTopPanel = (panel: 'scope' | 'create' | 'sprint') =>
    setActiveTopPanel((current) => (current === panel ? null : panel))

  useEffect(() => {
    if (prevStage.current === stageKey) return
    prevStage.current = stageKey
    setRightTab(defaultTab)
  }, [stageKey, defaultTab])

  useEffect(() => {
    if (!scrollTarget || (!isDesktop && mobilePane !== 'center')) return
    const target = document.getElementById(scrollTarget)
    target?.focus({ preventScroll: true })
    target?.scrollIntoView({ block: 'start' })
    setScrollTarget(null)
  }, [scrollTarget, mobilePane, isDesktop])

  function jumpToCenter(targetId?: string, event?: React.MouseEvent) {
    setMobilePane('center')
    if (targetId && (!event || !isDesktop)) {
      event?.preventDefault()
      setScrollTarget(targetId)
    }
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!isDesktop || !(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey) return
      const target = event.target as HTMLElement | null
      if (target && (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable)) return
      const key = event.key.toLowerCase()
      if (key === 'b') {
        event.preventDefault()
        setLeftCollapsed((v) => !v)
      } else if (key === 'j') {
        event.preventDefault()
        setRightCollapsed((v) => !v)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isDesktop])

  const { mutate, isPending, error } = useMutation({
    mutationKey: ['study', space.id],
    networkMode: 'always',
    onMutate: async (action: Action) => {
      if ('selection' in action) {
        await practiceSelection(space.id, action.practice_token, action.selection).catch(() => {
          throw new Error('本机存储不可用。请保留页面并重试。')
        })
        return true
      }
    },
    mutationFn: async (action: Action) => {
      const queryKey = ['space', space.id]
      const snapshot = client.getQueryState(queryKey)
      const updated = await request<Workbench>('/' + space.id, 'PATCH', action)
      if ('practice_token' in action && !('hint' in action))
        await practiceSelection(space.id, action.practice_token, null).catch(() => {})
      // A concurrent refresh may have withdrawn passages still present in this reply.
      if (client.getQueryState(queryKey) === snapshot) client.setQueryData(queryKey, updated)
      else await client.invalidateQueries({ queryKey }, { cancelRefetch: false })
      return updated
    },
    onSuccess: (_, action) => {
      if ('start_sprint' in action)
        setActiveTopPanel((panel) => (panel === 'sprint' ? null : panel))
    },
    onError: (_, action) => {
      if ('start_sprint' in action) void client.invalidateQueries({ queryKey: ['space', space.id] })
    },
  })

  const sources = cards.map(({ citation }) => [citation?.document_id, citation?.page])
  const showTutor = showReading && !space.quiz_pending && space.tutor_available
  const coverageEntries = Object.entries(space.coverage)
  const coveredUnits = coverageEntries.filter(
    ([, chapters]) => chapters.length > 0 && chapters.every((c) => space.available_chapters?.includes(c)),
  ).length

  function onTabKeyDown(event: React.KeyboardEvent, index: number) {
    const count = rightTabs.length
    let next = -1
    if (event.key === 'ArrowRight') next = (index + 1) % count
    else if (event.key === 'ArrowLeft') next = (index + count - 1) % count
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = count - 1
    if (next < 0) return
    event.preventDefault()
    setRightTab(rightTabs[next].id)
    rightTabRefs.current[next]?.focus()
  }

  const quizDock = isDesktop && stageKey === 'draft'
  const offline = !!offlineError || !online
  const backendBadge = !server
    ? { label: '本地独立', tone: 'om-badge om-badge-ok' }
    : offline
    ? { label: '连接异常', tone: 'om-badge om-badge-err' }
    : storageUnavailable
      ? { label: '临时连接', tone: 'om-badge om-badge-warn' }
      : webOrigin && server === webOrigin
        ? { label: '已连接本站', tone: 'om-badge om-badge-ok' }
        : isLocalServer(server)
          ? { label: '本地服务', tone: 'om-badge om-badge-ok' }
          : { label: '远端服务', tone: 'om-badge om-badge-ok' }

  const citation = showReading || (space.material_space && space.sprint && !space.practice) ? card?.citation : null
  const diagram = showReading && card?.diagram_type === 'circular_queue' ? space.diagram : null
  const deferred = space.sprint && (
    <>
      <h3 className="om-sprint-deferred">本轮未覆盖</h3>
      {space.sprint.deferred.map(({ topic, reason }) => (
        <p key={topic} className="om-muted-note">
          {topic} · {reason}
        </p>
      ))}
    </>
  )

  const rightPane = (
    <aside key="right" id="om-pane-right" className="om-pane-right" aria-label="证据与账本">
      {quizDock && <div ref={setSheetHost} className="om-quiz-sheet-host" />}
      <div className="om-right-tabs" role="tablist" aria-label="右栏功能切换">
        {rightTabs.map((tab, idx) => (
          <button
            key={tab.id}
            ref={(el) => {
              rightTabRefs.current[idx] = el
            }}
            id={'om-rtab-' + tab.id}
            type="button"
            role="tab"
            className="om-right-tab"
            tabIndex={rightTab === tab.id ? 0 : -1}
            aria-selected={rightTab === tab.id}
            aria-controls={'om-rpanel-' + tab.id}
            onClick={() => setRightTab(tab.id)}
            onKeyDown={(e) => onTabKeyDown(e, idx)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div
        role="tabpanel"
        id="om-rpanel-evidence"
        aria-labelledby="om-rtab-evidence"
        hidden={rightTab !== 'evidence'}
        tabIndex={0}
        className="om-right-body"
      >
        {stageKey === 'draft' ? (
          <div className="om-panel-card">
            <span className="om-section-title">测验作答中</span>
            <p className="om-muted-note">
              {isDesktop
                ? '测验进行中已隐藏原文证据与交互图示，请在上方答题卡核对并确认交卷。'
                : '测验进行中已隐藏原文证据与交互图示。请切回「学习主区」完成批量答题卡。'}
            </p>
          </div>
        ) : space.quiz_pending ? (
          <div className="om-panel-card">
            <span className="om-section-title">统测尚未交卷</span>
            <p className="om-muted-note">交卷前暂不展示原文证据与交互图示。</p>
          </div>
        ) : (
          <>
            {citation && (
              <div className="om-panel-card">
                <div className="om-section-header">
                  <span className="om-section-title">原文引用证据</span>
                  <span className="om-badge om-badge-accent">第 {citation.page} 页</span>
                </div>
                <p className="om-muted-note">{citation.document}</p>
                <blockquote className="om-cite-quote">
                  <CitedPage citation={citation} />
                </blockquote>
              </div>
            )}
            {rightTab === 'evidence' && diagram && (
              <Queue key={space.conflict?.active} {...diagram} />
            )}
            {!citation && !diagram && (
              <div className="om-panel-card">
                <span className="om-section-title">原文证据</span>
                <p className="om-muted-note">
                  {result
                    ? '可在逐题回顾中点击「回到原文」查看各题出处。'
                    : space.practice
                      ? '提交本题后可在练习卡内查看原文证据。'
                      : '当前章节暂无可展示的原文证据，可在左侧导入学习资料。'}
                </p>
              </div>
            )}
          </>
        )}
      </div>

      <div
        role="tabpanel"
        id="om-rpanel-ledger"
        aria-labelledby="om-rtab-ledger"
        hidden={rightTab !== 'ledger'}
        tabIndex={0}
        className="om-right-body"
      >
        {space.conflict && showSources && !result && !sourceRefresh && (
          <div className="om-panel-card om-conflict-notice" role={space.conflict.active ? undefined : 'alert'}>
            <div className="om-section-header">
              <span className="om-section-title">教材约定冲突</span>
              <span className={space.conflict.active ? 'om-badge om-badge-ok' : 'om-badge om-badge-err'}>
                {space.conflict.active ? '约定已生效' : '相关考点暂停计分'}
              </span>
            </div>
            <p className="om-muted-note">
              {space.conflict.active
                ? '涉及 rear 的题目按生效约定判分。'
                : '各资料对 rear 的定义不一致。确认生效约定后恢复计分。'}
            </p>
          </div>
        )}
        {sourceRefresh ? null : stageKey === 'draft' ? (
          <div className="om-panel-card">
            <span className="om-section-title">掌握账本</span>
            <p className="om-muted-note">
              交卷后，系统将重放作答记录，更新考点掌握状态与补弱队列。
            </p>
          </div>
        ) : result ? (
          <ResultsLedger
            space={space}
            result={result}
            pending={isPending}
            study={mutate}
            autoFocusSummary={focusSummary}
            onSummaryFocused={() => setFocusSummary(false)}
            onJumpToCenter={jumpToCenter}
          />
        ) : showPracticeQueue ? (
          <nav className="om-panel-card om-practice-queue" aria-label="单题练习">
            <h2>{space.sprint ? '冲刺队列' : '本章练习'}</h2>
            {(space.sprint?.covered ?? space.recommendations).map(({ topic, minutes, reason }) => (
              <button
                className="flex-col items-start text-left"
                key={topic}
                disabled={isPending || space.sprint_done.includes(topic)}
                aria-label={'练习 · ' + topic}
                onClick={() => {
                  setMobilePane('center')
                  mutate({ practice: topic, round_token: space.practice?.round_token ?? space.id })
                }}
              >
                <span>
                  {topic} · {minutes} 分钟
                </span>
                <small className="text-[var(--ink-muted)]">
                  {space.sprint_done.includes(topic) ? '已记录' : reason}
                </small>
              </button>
            ))}
            {space.candidate_topics.map((topic) => (
              <button
                key={topic}
                disabled={isPending}
                onClick={() => {
                  setMobilePane('center')
                  mutate({ practice: topic, round_token: space.id })
                }}
              >
                AI 变式 · {topic}
              </button>
            ))}
            {space.sprint && space.sprint.review_minutes > 0 && (
              <p className="om-muted-note">留 {space.sprint.review_minutes} 分钟复盘。</p>
            )}
            {deferred}
          </nav>
        ) : card?.citation && readingMaterials ? (
          <section className="om-panel-card" aria-label="学习记录">
            <h2>学习记录</h2>
            <strong>
              {card.citation.document} · 第 {card.citation.page} 页
            </strong>
            <p className="om-muted-note">
              阅读位置 · 第 {position + 1} / {cards.length} 张
            </p>
            {!space.practice && space.reading_only && <p className="om-muted-note">待补题 · 阅读原文不计入独立复测。</p>}
            {!space.reading_only && <p className="om-muted-note">本章已有题目，可选择「直接测」或「逐题练」。</p>}
            {deferred}
          </section>
        ) : (
          <div className="om-panel-card">
            <div className="om-section-header">
              <span className="om-section-title">掌握账本</span>
              <span className="om-badge">待测验</span>
            </div>
            <p className="om-muted-note">
              交卷后，系统根据有效作答、提示使用情况和题目异议计算考点掌握状态。
            </p>
            {!space.reading_only && (
              <button
                className="primary self-start"
                disabled={isPending}
                onClick={() => {
                  setMobilePane('center')
                  mutate({ study_mode: 'direct_test' })
                }}
              >
                直接开始本章测验
              </button>
            )}
          </div>
        )}
      </div>

      <div
        role="tabpanel"
        id="om-rpanel-privacy"
        aria-labelledby="om-rtab-privacy"
        hidden={rightTab !== 'privacy'}
        tabIndex={0}
        className="om-right-body"
      >
        <Consent space={space} />
        {rightTab === 'privacy' && <div ref={setPreviewHost} className="contents" />}
        <section className="om-panel-card" aria-label="后端连接与同步">
          <div className="om-section-header">
            <span className="om-section-title">后端连接与同步</span>
            <span className={backendBadge.tone}>{backendBadge.label}</span>
          </div>
          {rightTab === 'privacy' && <div ref={setSyncHost} className="contents" />}
          <Connection open />
        </section>
      </div>
    </aside>
  )

  const centerPane = (
    <section key="center" className="om-pane-center om-scroll-pane" aria-label="学习主区">
      <div className="om-focus-inner">
        {space.draft && (
          <Quiz
            key={space.draft.batch_token}
            space={space}
            pending={isPending}
            study={mutate}
            sheetHost={quizDock && !rightCollapsed ? sheetHost : null}
            onSubmitted={() => {
              setFocusSummary(true)
              setRightTab('ledger')
              if (isDesktop) setRightCollapsed(false)
              else setMobilePane('right')
            }}
          />
        )}
        {sourceRefresh && !space.practice ? null : result ? (
          <ResultsReview space={space} result={result} pending={isPending} study={mutate} />
        ) : space.practice || showPracticeQueue ? (
          space.practice ? (
            <Practice
              key={space.practice.batch_token}
              card={space.practice}
              space={space}
              pending={isPending}
              study={mutate}
            />
          ) : (
            <article className="om-card" aria-label="学习区">
              <div className="om-card-header">
                <div>
                  <div className="eyebrow">逐题练 · 待选题</div>
                  <h1>{space.chapter}</h1>
                </div>
              </div>
              <p>当前考点已核验题池已完成，可选择以下 AI 变式继续练习。</p>
              <div className="flex flex-wrap gap-2">
                {space.candidate_topics.map((topic) => (
                  <button
                    key={topic}
                    className="primary"
                    disabled={isPending}
                    onClick={() => mutate({ practice: topic, round_token: space.id })}
                  >
                    开始 AI 变式 · {topic}
                  </button>
                ))}
              </div>
            </article>
          )
        ) : space.draft ? null : (
          <article className="om-card" aria-label="学习区">
            {space.conflict && <Conventions conflict={space.conflict} pending={isPending} study={mutate} />}
            {!card && !questions.length && (
              <>
                <h1>{space.chapter}</h1>
                <p>{space.study_mode === 'learn_then_test' ? '本章暂无讲解卡' : '本章暂无题目'}</p>
              </>
            )}
            {card && (
              <>
                <div className="om-card-header">
                  <div>
                    <div className="eyebrow">
                      {space.material_space ? '资料回看' : '本章精读'} · 第 {position + 1} / {cards.length} 张
                    </div>
                    <h1 aria-live="polite">{card.title}</h1>
                  </div>
                </div>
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
                    url={space.material_space ? undefined : `/${space.id}/steps/${position}`}
                  />
                )}
                {space.quiz_pending && (
                  <button
                    className="primary self-start"
                    disabled={isPending}
                    onClick={() => mutate({ study_mode: 'direct_test' })}
                  >
                    继续本章测验
                  </button>
                )}
                {space.material_space && card.citation && !space.quiz_pending && !space.sprint && (
                  <QuestionEntry key={card.citation.document_id + '-' + card.citation.page}
                    space={space.id} citation={card.citation} topics={card.topics ?? []} />
                )}
                {space.material_space && !space.quiz_pending && !space.practice && !space.sprint && (
                  space.candidate_topics.includes(card.topic) ? (
                    <button
                      autoFocus
                      className="self-start"
                      disabled={isPending}
                      onClick={() => mutate({ practice: card.topic, round_token: space.id })}
                    >
                      继续本页练习
                    </button>
                  ) : (
                    space.tutor_available && <Tutor key={card.topic} space={space} topic={card.topic} />
                  )
                )}
                <nav className="om-card-footer" aria-label="讲解卡">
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
          </article>
        )}
        {!sourceRefresh && showReading && !space.quiz_pending && (
          <PersonalHistory space={space} pending={isPending} study={mutate} />
        )}
        {showTutor && (
          <div className="om-card">
            <Tutor space={space} />
          </div>
        )}
      </div>
    </section>
  )

  return (
    <Privacy value={{
      preview: previewHost, previewToken, setPreviewToken,
      sync: syncHost, offline, staleSources: !!sourceRefresh, jumpToCenter,
    }}>
      <div className="om-topbar-wrap">
        <div className="om-topbar">
          <div className="om-topbar-left">
            <button
              type="button"
              className="om-icon-btn om-desktop-only"
              aria-label="折叠左栏"
              aria-expanded={!leftCollapsed}
              aria-controls="om-pane-left"
              title="折叠/展开左栏 (Ctrl+B)"
              onClick={() => setLeftCollapsed((v) => !v)}
            >
              <PanelLeft aria-hidden />
            </button>
            <div className="om-brand">
              <BrandMark />
              <span>OpenMind</span>
            </div>
            <div className="om-space-wrap">
              <select
                className="om-space-select"
                aria-label="切换学习空间"
                disabled={creating}
                value={space.id}
                onChange={(e) => void navigate({ search: { space: e.target.value } })}
              >
                {catalog.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.subject} · {item.chapter}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="om-space-add"
                aria-label={creatingSpace ? '取消新建' : '新建空间'}
                disabled={creating}
                aria-expanded={creatingSpace}
                onClick={() => toggleTopPanel('create')}
              >
                {creatingSpace ? <X aria-hidden /> : <Plus aria-hidden />}
                <span className="om-space-add-text">{creatingSpace ? '取消' : '新建空间'}</span>
              </button>
            </div>
            <button
              type="button"
              className="om-icon-btn om-mobile-only"
              aria-label="连接与隐私"
              onClick={() => {
                setMobilePane('right')
                setRightTab('privacy')
              }}
            >
              <Settings aria-hidden />
            </button>
          </div>

          <header className="om-topbar-banner">
            <div className="om-topbar-row">
              <div className="om-topbar-center">
                <button
                  type="button"
                  className="om-scope-trigger"
                  disabled={creating}
                  aria-expanded={scopeOpen}
                  onClick={() => toggleTopPanel('scope')}
                >
                  <span className="om-scope-label">当前范围</span>
                  <span className="om-scope-value">
                    {space.subject} · {space.chapter}
                  </span>
                  <span className="om-scope-count">
                    {coveredUnits}/{coverageEntries.length} 单元
                  </span>
                  {space.sprint && (
                    <span className="om-badge om-badge-warn">
                      {space.sprint.brief
                        ? '单卡'
                        : space.sprint.minutes
                          ? space.sprint.minutes + ' 分钟'
                          : '冲刺'}
                    </span>
                  )}
                  {scopeOpen ? <ChevronUp aria-hidden /> : <ChevronDown aria-hidden />}
                </button>
              </div>

              <div className="om-topbar-right">
                <div className="om-segmented" role="group" aria-label="学习模式">
                  {(Object.keys(modes) as Workbench['study_mode'][]).map((mode) => (
                    <button
                      type="button"
                      key={mode}
                      aria-pressed={mode === space.study_mode}
                      disabled={isPending || !!space.sprint}
                      onClick={() => {
                        setMobilePane('center')
                        mutate({ study_mode: mode })
                      }}
                    >
                      {modes[mode]}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  className="om-sprint-btn"
                  aria-pressed={!!space.sprint || sprintOpen}
                  disabled={creating || isPending || (space.reading_only && !card && !space.sprint)}
                  onClick={() => {
                    if (space.sprint) {
                      setActiveTopPanel(null)
                      setMobilePane('center')
                      sprintBarRef.current?.focus()
                      sprintBarRef.current?.scrollIntoView({ block: 'nearest' })
                    } else {
                      toggleTopPanel('sprint')
                    }
                  }}
                >
                  <Zap aria-hidden />
                  <span>
                    {space.sprint
                      ? space.sprint.brief
                        ? '冲刺中 · 单卡'
                        : space.sprint.minutes
                          ? '冲刺中 · ' + space.sprint.minutes + ' 分钟'
                          : '冲刺中'
                      : '10 分钟冲刺'}
                  </span>
                </button>
                {(!server || server !== webOrigin) && (
                  <span className={'om-desktop-only ' + backendBadge.tone}>{backendBadge.label}</span>
                )}
                <button
                  type="button"
                  className="om-icon-btn om-desktop-only"
                  aria-label="折叠右栏"
                  aria-expanded={!rightCollapsed}
                  aria-controls="om-pane-right"
                  title="折叠/展开右栏 (Ctrl+J)"
                  onClick={() => setRightCollapsed((v) => !v)}
                >
                  <PanelRight aria-hidden />
                </button>
              </div>
            </div>

            {scopeOpen && (
              <div className="om-scope-panel" role="region" aria-label="学习范围">
                <ul className="om-coverage" aria-label="学科覆盖范围">
                  {coverageEntries.map(([name, chapters]) => {
                    const count = chapters.filter((c) => space.available_chapters?.includes(c)).length
                    const complete = count > 0 && count === chapters.length
                    return (
                      <li key={name} className={complete ? 'included' : ''}>
                        {complete ? <CircleCheck aria-hidden /> : <CircleDashed aria-hidden />}
                        <span className="shrink-0">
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
                {!space.sprint && (
                  <ScopeEditor
                    key={JSON.stringify(space.coverage)}
                    space={space}
                    pending={isPending}
                    study={mutate}
                  />
                )}
              </div>
            )}
          </header>
        </div>

        {creatingSpace && (
          <div className="om-inline-bar" role="region" aria-label="新建学习空间">
            <div className="om-inline-bar-inner">
              <SpaceCreateForm onCancel={() => setActiveTopPanel(null)} />
            </div>
          </div>
        )}

        {space.sprint ? (
          <section className="om-sprint-active" aria-label="冲刺状态" ref={sprintBarRef} tabIndex={-1}>
            <div className="om-sprint-active-meta">
              <strong>
                {space.sprint.brief
                  ? '单卡练习'
                  : space.sprint.minutes
                    ? '冲刺中 · ' + space.sprint.minutes + ' 分钟'
                    : '按优先级冲刺'}
              </strong>
              {space.sprint.minutes && <SprintClock space={space} />}
              <span>原进度已保留，时间到后不会自动交卷。</span>
            </div>
            <button
              disabled={isPending}
              onClick={() => {
                setMobilePane('center')
                mutate({ end_sprint: true })
              }}
            >
              退出冲刺
            </button>
          </section>
        ) : (
          sprintOpen && !sourceRefresh &&
          (!space.reading_only || card) && (
            <div className="om-inline-bar">
              <div className="om-inline-bar-inner">
                <Sprint
                  key={JSON.stringify([space.coverage, sources])}
                  space={space}
                  study={(action) => {
                    if ('start_sprint' in action) setMobilePane('center')
                    mutate(action)
                  }}
                  pending={isPending}
                />
              </div>
            </div>
          )
        )}
      </div>

      <div className="om-mobile-switcher" role="group" aria-label="工作区切换">
        {mobilePanes.map((pane) => (
          <button
            key={pane.id}
            type="button"
            className="om-mobile-pane-btn"
            aria-pressed={mobilePane === pane.id}
            onClick={() => setMobilePane(pane.id)}
          >
            {pane.label}
          </button>
        ))}
      </div>

      <main
        className="om-workspace"
        data-left-collapsed={leftCollapsed}
        data-right-collapsed={rightCollapsed}
        data-mobile-pane={mobilePane}
      >
        {(sourceRefresh || offlineError || error) && (
          <div className="om-workspace-alerts">
            {sourceRefresh === 'pending' ? (
              <p role="status" className="om-offline-alert">正在刷新学习内容…</p>
            ) : sourceRefresh ? (
              <div role="alert" className="om-offline-alert">
                {sourceRefresh === 'history' ? '学习记录已删除' : '资料已变更'}，暂时无法刷新学习内容。
                <button onClick={() => refreshWorkspace(sourceRefresh)}>重试刷新</button>
              </div>
            ) : offlineError && (
              <p role="alert" className="om-offline-alert">
                离线作答中，连接恢复后可重试保存。
              </p>
            )}
            {error && (
              <p role="alert" className="om-offline-alert om-error-alert">
                {error.message}
              </p>
            )}
          </div>
        )}

        <aside id="om-pane-left" className="om-pane-left" aria-label="资料与目录">
          {showSources ? (
            <section className="om-pane-section">
              <Materials workbench={space} refresh={(doc, pages) => refreshWorkspace('materials', doc, pages)} />
            </section>
          ) : (
            <section className="om-pane-section">
              <p className="om-muted-note">
                {space.draft ? '测验进行中，学习资料与章节目录已暂时隐藏。' : '冲刺进行中，可专注于当前优先任务。'}
              </p>
            </section>
          )}
          {showSources && card && (
            <section className="om-pane-section">
              <div className="om-section-header">
                <h2 className="om-section-title">
                  <List aria-hidden />
                  本章目录
                </h2>
                <span className="om-muted-note">{cards.length} 个考点</span>
              </div>
              <nav className="om-outline" aria-label="本章目录">
                {cards.map(({ topic }, index) => {
                  const masteryState = space.result?.summary.mastery[topic]
                  const badge = masteryState
                    ? { label: masteryLabels[masteryState] ?? masteryState, tone: masteryBadgeClass(masteryState) }
                    : space.material_space && space.candidate_topics.includes(topic)
                      ? { label: '待练习', tone: 'om-badge om-badge-accent' }
                      : index === position && !space.practice && !space.quiz_pending
                        ? { label: '阅读中', tone: 'om-badge om-badge-accent' }
                        : null
                  return (
                    <button
                      key={topic}
                      className="om-topic-btn"
                      disabled={isPending}
                      aria-current={position === index ? 'step' : undefined}
                      onClick={() => {
                        setMobilePane('center')
                        mutate({ position: index })
                      }}
                    >
                      <span className="om-topic-idx" aria-hidden>
                        {index + 1}
                      </span>
                      <span className="truncate flex-1">{topic}</span>
                      {badge && <span className={badge.tone + ' om-topic-badge'}>{badge.label}</span>}
                    </button>
                  )
                })}
              </nav>
            </section>
          )}
          {!sourceRefresh && !card && result && (
            <section className="om-pane-section">
              <div className="om-section-header">
                <h2 className="om-section-title">
                  <List aria-hidden />
                  本章考点
                </h2>
                <span className="om-muted-note">{result.attempts.length} 个考点</span>
              </div>
              <nav className="om-outline" aria-label="本章考点">
                {result.attempts.map(({ topic, question_id }, index) => {
                  const state = result.summary.mastery[topic]
                  const label = (
                    <>
                      <span className="om-topic-idx" aria-hidden>
                        {index + 1}
                      </span>
                      <span className="truncate flex-1">{topic}</span>
                      {state && (
                        <span className={masteryBadgeClass(state) + ' om-topic-badge'}>
                          {masteryLabels[state] ?? state}
                        </span>
                      )}
                    </>
                  )
                  return space.practice ? (
                    <div key={question_id} className="om-topic-row">{label}</div>
                  ) : (
                    <a
                      key={question_id}
                      href={'#' + question_id}
                      className="om-topic-btn"
                      onClick={(event) => jumpToCenter(question_id, event)}
                    >
                      {label}
                    </a>
                  )
                })}
              </nav>
            </section>
          )}
          <section className="om-pane-section om-pane-footer">
            <Remove
              type="学习记录"
              name={space.subject + ' · ' + space.chapter}
              path={'/' + space.id + '/history'}
              onRemoved={() => refreshWorkspace('history')}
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
          </section>
        </aside>

        {/* Shift+Tab from the first question must reach the docked answer sheet. */}
        {quizDock ? (
          <>
            {rightPane}
            {centerPane}
          </>
        ) : (
          <>
            {centerPane}
            {rightPane}
          </>
        )}
      </main>
    </Privacy>
  )
}

function App() {
  const [ready, setReady] = useState(!storageUnavailable)
  if (!ready)
    return (
      <main className="om-standalone">
        <h1>连接 OpenMind</h1>
        <p role="alert">无法读取本机连接设置。可以使用本机资料库，或临时连接服务器。</p>
        <button type="button" onClick={() => setReady(true)}>打开本地独立模式</button>
        <Connection open onReady={() => setReady(true)} />
      </main>
    )
  return (
    <>
      {storageUnavailable && server && (
        <p className="om-temp-banner wrap-anywhere">
          本次临时连接 {server}，请在离开前确认作答已保存。
        </p>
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
  const fallbackId = selected ?? '00000000-0000-4000-8000-000000000408'
  const id = selected ? catalog.data?.find((item) => item.id === selected)?.id : catalog.data?.[0]?.id
  const study = useQuery({
    queryKey: ['space', id ?? fallbackId],
    queryFn: () => request<Workbench>('/' + id),
    enabled: !!id,
    gcTime: 0,
  })
  const error = catalog.error ?? study.error
  useEffect(() => {
    if (!study.data || study.error) return
    if (!catalog.data) void catalog.refetch()
    void localReview(study.data.id, study.data).catch(() => {})
  }, [study.data, study.error, catalog.data, catalog.refetch])
  const offline = useQuery({
    queryKey: ['offline', selected],
    gcTime: 0,
    enabled: !!server && !!error && !(error instanceof AccessDenied) && !study.data,
    queryFn: async () => (await localReview(fallbackId)) ?? (await localDraft(fallbackId))?.space ?? null,
  })
  if (offline.isLoading)
    return (
      <p role="status" className="om-status-screen">
        正在恢复本机草稿…
      </p>
    )
  const space = error instanceof AccessDenied ? undefined : study.data ?? (error && offline.data)
  if (!error && !selected && catalog.data?.length === 0)
    return (
      <main className="om-standalone">
        <h1>新建学习空间</h1>
        <SpaceCreateForm />
        <Connection />
      </main>
    )
  if ((error && !space) || (catalog.data && !id))
    return (
      <main className="om-standalone">
        <p role="alert">
          {error instanceof AccessDenied
            ? error.message
            : error
              ? server ? '无法打开学习空间，请检查连接后重试。' : '无法打开本机资料库。' + error.message
              : '学习空间不存在'}
        </p>
        <Connection open={!!error} />
        <a className="inline-flex items-center underline" href="/">
          返回学习空间
        </a>
      </main>
    )
  if (!space)
    return (
      <p role="status" className="om-status-screen">
        正在打开学习空间…
      </p>
    )
  return <Chapter key={space.id} space={space} catalog={catalog.data ?? [space]} offlineError={error} />
}

createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={client}>
    <RouterProvider router={router} />
  </QueryClientProvider>,
)
