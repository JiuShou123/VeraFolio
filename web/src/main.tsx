import { ExecutionTraceDiagram } from './ExecutionTraceDiagram'
import { InkLayer } from './Ink'
import { onlineManager, QueryClient, QueryClientProvider, useIsMutating, useMutation, useQuery } from '@tanstack/react-query'
import { createRootRoute, createRoute, createRouter, RouterProvider } from '@tanstack/react-router'
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Layers,
  NotebookText,
  ChevronDown,
  ChevronUp,
  CircleCheck,
  CircleDashed,
  List,
  PanelLeft,
  PanelRight,
  Plus,
  X,
  Zap,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { AccessDenied, request, type Action, type Citation, type Space, type Workbench } from './api'
import { useSyncBadge } from './syncStatus'
import { HubSync } from './HubSync'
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
import { VisualPractice } from './VisualPractice'
import { Materials, QuestionEntry, Remove } from './Materials'
import { CitedPage, Figures, locator, Reading, SourceReview } from './Reading'
import { Selectable } from './Selection'
import { Flashcards } from './Flashcards'
import { Generate } from './Generate'
import { DomainPack, PackPicker } from './packs/DomainPack'
import { packs } from './packs/domain'
import { Summary } from './StudySummary'
import { Quiz } from './Quiz'
import { masteryBadgeClass, masteryLabel, PersonalHistory, ResultsLedger, ResultsReview } from './Results'
import { Practice } from './Practice'
import { Sprint, SprintClock } from './Sprint'
import { Queue } from './Queue'
import { Consent, Tutor, WidgetText } from './Tutor'
import { Privacy } from './Privacy'
import './styles.css'
import './quiz.css'
import { LanguageProvider, useLanguage } from './language'
import { MemoryEditor, Brief } from './LearnerMemory'
import { useSettings } from './Settings'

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

const rightTabs = [
  { id: 'evidence', label: ['证据与图示', 'Evidence'] },
  { id: 'ledger', label: ['掌握账本', 'Mastery'] },
  { id: 'privacy', label: ['模型与隐私', 'Privacy'] },
] as const
type RightTab = (typeof rightTabs)[number]['id']

const mobilePanes = [
  { id: 'left', label: ['资料与目录', 'Sources'] },
  { id: 'center', label: ['学习主区', 'Study'] },
  { id: 'right', label: ['证据与账本', 'Review'] },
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

function ScopeEditor({
  space,
  pending,
  study,
}: {
  space: Workbench
  pending: boolean
  study: (action: Action) => void
}) {
  const { t } = useLanguage()
  const [units, setUnits] = useState(() =>
    Object.entries(space.coverage).map(([name, chapters]) => ({ name, chapters: chapters.join('\n') })),
  )
  const [error, setError] = useState('')
  return (
    <details className="om-scope-editor">
      <summary>{t('调整学习范围', 'Edit scope')}</summary>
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
            setError(t('请为各单元填写不同的名称。', 'Give each unit a different name.'))
            return
          }
          setError('')
          study({ coverage })
        }}
      >
        <p className="om-muted-note">{t(`每行一章，需保留当前章节「${space.chapter}」。章节留空表示暂未覆盖。`, `Enter one chapter per line. Keep “${space.chapter}” in scope. Leave a unit blank to exclude it.`)}</p>
        {units.map((unit, i) => (
          <fieldset key={i}>
            <label>
              {t('单元名称', 'Unit name')} {i + 1}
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
              {t('所含章节', 'Chapters')} {i + 1}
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
                {t('移除单元', 'Remove unit')} {i + 1}
              </button>
            )}
          </fieldset>
        ))}
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setUnits([...units, { name: '', chapters: '' }])}>
            {t('添加单元', 'Add unit')}
          </button>
          <button className="primary" disabled={pending}>
            {t('保存学习范围', 'Save scope')}
          </button>
        </div>
        {error && <p role="alert">{error}</p>}
      </form>
    </details>
  )
}

const createSpaceKey = ['create-space']

function SpaceCreateForm({ onCancel }: { onCancel?: () => void }) {
  const { t } = useLanguage()
  const navigate = route.useNavigate()
  const create = useMutation({
    mutationKey: createSpaceKey,
    networkMode: 'always',
    mutationFn: (scope: FormData) => {
      const { pack, ...fields } = Object.fromEntries(scope)
      return request<Workbench>('', 'POST', { ...fields, domain: { pack, preset: '', skills: [] } })
    },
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
        {t('学科名称', 'Subject')}
        <input name="subject" placeholder={t('例如 数学一', 'e.g. Calculus')} required maxLength={32} pattern=".*\S.*" />
      </label>
      <label>
        {t('当前章节', 'Current chapter')}
        <input name="chapter" placeholder={t('例如 极限', 'e.g. Limits')} required maxLength={80} pattern=".*\S.*" />
      </label>
      <PackPicker />
      <div className="flex flex-wrap gap-2">
        {onCancel && (
          <button type="button" disabled={create.isPending} onClick={onCancel}>
            {t('取消新建', 'Cancel creation')}
          </button>
        )}
        <button className="primary" disabled={create.isPending}>
          {t('创建并进入', 'Create and open')}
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
  const { t, ui } = useLanguage()
  const navigate = route.useNavigate()
  const isDesktop = useIsDesktop()
  const settings = useSettings(space,catalog)
  const modes = {
    learn_then_test: t('先学后测', 'Learn first'),
    direct_test: t('直接测', 'Quiz now'),
    practice_one_by_one: t('逐题练', 'Practice'),
  }
  const [sourceRefresh, setSourceRefresh] = useState<'pending' | 'history' | 'materials'>()
  const [review, setReview] = useState<{ path: string; quiz: boolean | 'visual' }>()
  const [showSummary, setShowSummary] = useState(false)
  const [showDeck, setShowDeck] = useState(false)
  async function refreshWorkspace(change: 'history' | 'materials', document?: string, excluded?: number[]) {
    // A failed refetch keeps React Query's previous data, including withdrawn passages.
    setSourceRefresh('pending')
    setReview(undefined)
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
  const showReading = showSources && !result && !space.practice && !review

  const [leftCollapsed, setLeftCollapsed] = useState(false)
  const [rightCollapsed, setRightCollapsed] = useState(false)
  const [activeTopPanel, setActiveTopPanel] = useState<'scope' | 'create' | 'sprint' | null>(null)
  const [rightTab, setRightTab] = useState<RightTab>(defaultTab)
  const [mobilePane, setMobilePane] = useState<MobilePane>('center')
  const [progressHost, setProgressHost] = useState<HTMLDivElement | null>(null)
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
      setReview(undefined)
      if ('selection' in action) {
        await practiceSelection(space.id, action.practice_token, action.selection).catch(() => {
          throw new Error(t('本机存储不可用。请保留页面并重试。', 'Local storage unavailable. Keep the page open and retry.'))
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
      setShowDeck(false)
      if ('start_sprint' in action)
        setActiveTopPanel((panel) => (panel === 'sprint' ? null : panel))
    },
    onError: (_, action) => {
      if ('start_sprint' in action) void client.invalidateQueries({ queryKey: ['space', space.id] })
    },
  })

  const sources = cards.map(({ citation }) => [citation?.document_id, citation?.page])
  const prefill = useRef<(text: string) => void>(null)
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
  const localBadge = useSyncBadge(t)
  const backendBadge = !server
    ? localBadge
    : offline
    ? { label: t('连接异常', 'Disconnected'), tone: 'om-badge om-badge-err' }
    : storageUnavailable
      ? { label: t('临时连接', 'Temporary'), tone: 'om-badge om-badge-warn' }
      : webOrigin && server === webOrigin
        ? { label: t('已连接本站', 'Connected'), tone: 'om-badge om-badge-ok' }
        : isLocalServer(server)
          ? { label: t('本地服务', 'Local server'), tone: 'om-badge om-badge-ok' }
          : { label: t('远端服务', 'Remote server'), tone: 'om-badge om-badge-ok' }

  const source = useQuery({
    queryKey: ['unit', review?.path], queryFn: () => request<Citation>(review!.path),
    enabled: !!review && review.quiz !== 'visual' && showSources && !space.quiz_pending, gcTime: 0,
  })
  const citation = review && !review.quiz && showSources && !source.error ? source.data :
    showReading || (space.material_space && space.sprint && !space.practice) ? card?.citation : null
  const diagram = showReading && card?.diagram_type === 'circular_queue' ? space.diagram : null
  const deferred = space.sprint && (
    <>
      <h3 className="om-sprint-deferred">{t('本轮未覆盖', 'Outside this round')}</h3>
      {space.sprint.deferred.map(({ topic, reason }) => (
        <p key={topic} className="om-muted-note">
          {topic} · {reason}
        </p>
      ))}
    </>
  )

  const rightPane = (
    <aside key="right" id="om-pane-right" className="om-pane-right" aria-label={t('证据与账本', 'Review')}>
      {quizDock && <div ref={setSheetHost} className="om-quiz-sheet-host" />}
      <div className="om-right-tabs" role="tablist" aria-label={t('右栏功能切换', 'Review tabs')}>
        {rightTabs.map((tab, idx) => (
          <button
            key={tab.id}
            ref={(el) => {
              rightTabRefs.current[idx] = el
            }}
            aria-label={tab.id === 'privacy' && !server ? t('同步与记忆 · 模型与隐私','Sync and memory · Privacy') : undefined}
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
            {tab.id === 'privacy' && !server ? t('同步与记忆','Sync & memory') : t(tab.label[0], tab.label[1])}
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
            <span className="om-section-title">{t('测验作答中', 'Quiz in progress')}</span>
            <p className="om-muted-note">
              {isDesktop
                ? t('测验进行中已隐藏原文证据与交互图示，请在上方答题卡核对并确认交卷。', 'Citations and diagrams are hidden during the quiz. Check your answers and submit above.')
                : t('测验进行中已隐藏原文证据与交互图示。请切回「学习主区」完成批量答题卡。', 'Citations and diagrams are hidden during the quiz. Return to Study to complete your answer sheet.')}
            </p>
          </div>
        ) : space.quiz_pending ? (
          <div className="om-panel-card">
            <span className="om-section-title">{t('统测尚未交卷', 'Quiz pending')}</span>
            <p className="om-muted-note">{t('交卷前暂不展示原文证据与交互图示。', 'Citations and diagrams are hidden until submission.')}</p>
          </div>
        ) : (
          <>
            {citation && (
              <div className="om-evidence">
                <div className="om-section-header">
                  <h2 className="om-section-title"><BookOpen aria-hidden /> {t('原文引用证据', 'Source citation')}</h2>
                  <span className="om-badge om-badge-ok">{locator(t, citation)}</span>
                </div>
                <p className="om-muted-note">{citation.document}</p>
                <Selectable citation={citation}>
                  <blockquote className="om-cite-quote">
                    <CitedPage citation={citation} />
                  </blockquote>
                </Selectable>
                <Figures citation={citation} />
              </div>
            )}
            {rightTab === 'evidence' && diagram && (
              <Queue key={space.conflict?.active} {...diagram} />
            )}
            <ExecutionTraceDiagram key={space.id} space={space.id} />
            {!citation && !diagram && (
              <div className="om-panel-card">
                <span className="om-section-title">{t('原文证据', 'Citation')}</span>
                <p className="om-muted-note">
                  {result
                    ? t('可在逐题回顾中点击「回到原文」查看各题出处。', 'Choose “View source” when reviewing an answer to see its citation.')
                    : space.practice
                      ? t('提交本题后可在练习卡内查看原文证据。', 'Submit your answer to see its citation.')
                      : t('当前章节暂无可展示的原文证据，可在左侧导入学习资料。', 'No citations for this chapter. Import materials in Sources.')}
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
              <span className="om-section-title">{t('教材约定冲突', 'Textbook conventions conflict')}</span>
              <span className={space.conflict.active ? 'om-badge om-badge-ok' : 'om-badge om-badge-err'}>
                {space.conflict.active ? t('约定已生效', 'Convention applied') : t('相关考点暂停计分', 'Scoring paused for affected topics')}
              </span>
            </div>
            <p className="om-muted-note">
              {space.conflict.active
                ? t('涉及 rear 的题目按生效约定判分。', 'Questions about rear use the active convention.')
                : t('各资料对 rear 的定义不一致。确认生效约定后恢复计分。', 'Sources disagree on the definition of rear. Choose a convention to resume scoring.')}
            </p>
          </div>
        )}
        {sourceRefresh ? null : stageKey === 'draft' ? (
          <div className="om-panel-card">
            <span className="om-section-title">{t('掌握账本', 'Mastery ledger')}</span>
            <p className="om-muted-note">
              {t('交卷后，系统将重放作答记录，更新考点掌握状态与补弱队列。', 'After submission, your attempts update topic mastery and the review queue.')}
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
          <nav className="om-panel-card om-practice-queue" aria-label={t('单题练习', 'Single-question practice')}>
            <h2>{space.sprint ? t('冲刺队列', 'Sprint queue') : t('本章练习', 'Chapter practice')}</h2>
            {(space.sprint?.covered ?? space.recommendations).map(({ topic, minutes, reason }) => (
              <button
                className="flex-col items-start text-left"
                key={topic}
                disabled={isPending || space.sprint_done.includes(topic)}
                aria-label={t('练习 · ', 'Practice · ') + topic}
                onClick={() => {
                  setMobilePane('center')
                  mutate({ practice: topic, round_token: space.practice?.round_token ?? space.id })
                }}
              >
                <span>
                  {topic} · {minutes} {t('分钟', 'min')}
                </span>
                <small className="text-[var(--ink-muted)]">
                  {space.sprint_done.includes(topic) ? t('已记录', 'Recorded') : reason}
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
                {t('AI 变式 ·', 'AI variant ·')} {topic}
              </button>
            ))}
            {space.sprint && space.sprint.review_minutes > 0 && (
              <p className="om-muted-note">{t(`留 ${space.sprint.review_minutes} 分钟复盘。`, `Save ${space.sprint.review_minutes} min for review.`)}</p>
            )}
            {deferred}
          </nav>
        ) : card?.citation && readingMaterials ? (
          <section className="om-panel-card" aria-label={t('学习记录', 'Study history')}>
            <h2>{t('学习记录', 'Study history')}</h2>
            <strong>
              {card.citation.document} · {locator(t, card.citation)}
            </strong>
            <p className="om-muted-note">
              {t('阅读位置 ·', 'Reading position ·')} {t(`第 ${position + 1} / ${cards.length} 张`, `Card ${position + 1} of ${cards.length}`)}
            </p>
            {!space.practice && space.reading_only && <p className="om-muted-note">{t('待补题 · 阅读原文不计入独立复测。', 'Questions needed. Reading the source does not count as an independent retest.')}</p>}
            {!space.reading_only && <p className="om-muted-note">{t('本章已有题目，可选择「直接测」或「逐题练」。', 'Questions available. Choose Quiz now or Practice.')}</p>}
            {deferred}
          </section>
        ) : (
          <div className="om-panel-card">
            <div className="om-section-header">
              <span className="om-section-title">{t('掌握账本', 'Mastery ledger')}</span>
              <span className="om-badge">{t('待测验', 'Quiz pending')}</span>
            </div>
            <p className="om-muted-note">
              {t('交卷后，系统根据有效作答、提示使用情况和题目异议计算考点掌握状态。', 'After submission, mastery reflects valid attempts, hints and disputes.')}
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
                {t('直接开始本章测验', 'Start chapter quiz')}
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
        {!server && rightTab === 'privacy' && !sourceRefresh && <MemoryEditor space={space} />}
        <Consent space={space} />
        {rightTab === 'privacy' && <div ref={setPreviewHost} className="contents" />}
        <section className="om-panel-card" aria-label={t('后端连接与同步', 'Connection and sync')}>
          <div className="om-section-header">
            <span className="om-section-title">{t('后端连接与同步', 'Connection and sync')}</span>
            <span className={backendBadge.tone}>{backendBadge.label}</span>
          </div>
          {rightTab === 'privacy' && <div ref={setSyncHost} className="contents" />}
          <Connection open />
        </section>
      </div>
    </aside>
  )

  const centerPane = (
    <section key="center" className="om-pane-center om-scroll-pane" aria-label={t('学习主区', 'Study')}>
      <div className="om-focus-inner">
        {!server && !sourceRefresh && !space.practice && <Brief space={space} />}
        {space.domain.pack && showReading && !sourceRefresh && !space.quiz_pending &&
          <DomainPack key={space.id + space.domain.pack} space={space} />}
        {showDeck && showSources && !sourceRefresh && !space.quiz_pending &&
          <Flashcards space={space} close={() => setShowDeck(false)} />}
        {showSummary && showReading && !sourceRefresh && !space.quiz_pending &&
          <Summary space={space} close={() => setShowSummary(false)} />}
        {space.draft && (
          <Quiz
            key={space.draft.batch_token}
            space={space}
            pending={isPending}
            study={mutate}
            progressHost={quizDock && !leftCollapsed ? progressHost : null}
            sheetHost={quizDock && !rightCollapsed ? sheetHost : null}
            onSubmitted={() => {
              setFocusSummary(true)
              setRightTab('ledger')
              if (isDesktop) setRightCollapsed(false)
              else setMobilePane('right')
            }}
          />
        )}
        {sourceRefresh && !space.practice ? null : review && showSources ? (
          review.quiz === 'visual' ? <VisualPractice key={review.path} space={space.id} path={review.path} close={() => setReview(undefined)} /> :
          <SourceReview key={review.path + review.quiz} source={source} quiz={review.quiz} close={() => setReview(undefined)} />
        ) : result ? (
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
            <article className="om-card" aria-label={t('学习区', 'Study area')}>
              <div className="om-card-header">
                <div>
                  <div className="eyebrow">{t('逐题练 · 待选题', 'Practice · Choose a question')}</div>
                  <h1>{space.chapter}</h1>
                </div>
              </div>
              <p>{t('当前考点已核验题池已完成，可选择以下 AI 变式继续练习。', 'You finished the verified questions. Choose an AI variant to keep practicing.')}</p>
              <div className="flex flex-wrap gap-2">
                {space.candidate_topics.map((topic) => (
                  <button
                    key={topic}
                    className="primary"
                    disabled={isPending}
                    onClick={() => mutate({ practice: topic, round_token: space.id })}
                  >
                    {t('开始 AI 变式 ·', 'Start AI variant ·')} {topic}
                  </button>
                ))}
              </div>
            </article>
          )
        ) : space.draft ? null : (
          <article className="om-card" aria-label={t('学习区', 'Study area')}>
            {space.conflict && <Conventions conflict={space.conflict} pending={isPending} study={mutate} />}
            {!card && !questions.length && (
              <>
                <h1>{space.chapter}</h1>
                <p>{space.study_mode === 'learn_then_test' ? t('本章暂无讲解卡', 'No lessons yet') : t('本章暂无题目', 'No questions yet')}</p>
              </>
            )}
            {card && (
              <>
                <div className="om-reading-title">
                  <h1 aria-live="polite">{card.title}</h1>
                  <span>{space.material_space ? t('资料回看', 'Source review') : t('本章精读', 'Chapter reading')}</span>
                </div>
                <InkLayer citation={space.quiz_pending ? undefined : card.citation}>
                  <WidgetText text={card.body} space={space} onPrompt={showTutor ? text => prefill.current!(text) : undefined}
                    citation={space.quiz_pending ? undefined : card.citation} field={space.material_space ? 'source' : 'body'} />
                </InkLayer>
                {card.citation && !space.quiz_pending && <Figures citation={card.citation} />}
                {card.comparison ? (
                  <table className="comparison">
                    <caption>{card.formula}</caption>
                    <thead>
                      <tr>
                        <th>{t('结构', 'Structure')}</th>
                        <th>{t('规则', 'Rule')}</th>
                        <th>{t('取出顺序', 'Removal order')}</th>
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
                    <Selectable citation={space.quiz_pending ? undefined : card.citation} field="formula">
                      <section className="formula" aria-label={t('公式', 'Formula')} tabIndex={0}>
                        {card.formula}
                      </section>
                    </Selectable>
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
                    {t('继续本章测验', 'Resume chapter quiz')}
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
                      {t('继续本页练习', 'Resume practice')}
                    </button>
                  ) : (
                    server && space.tutor_available && <Tutor key={card.topic} space={space} topic={card.topic} />
                  )
                )}
                <nav className="om-card-footer" aria-label={t('讲解卡', 'Lesson cards')}>
                  <button
                    disabled={isPending || position === 0}
                    onClick={() => mutate({ position: position - 1 })}
                  >
                    <ArrowLeft aria-hidden />
                    {t('上一张', 'Previous')}
                  </button>
                  <div className="om-reading-progress">
                    <progress aria-label={t('阅读进度', 'Reading progress')} max={cards.length} value={position + 1} />
                    <span>{t(`第 ${position + 1} / ${cards.length} 张`, `Card ${position + 1} of ${cards.length}`)}</span>
                  </div>
                  {position < cards.length - 1 ? (
                    <button
                      disabled={isPending}
                      className="primary"
                      onClick={() => mutate({ position: position + 1 })}
                    >
                      {t('下一张', 'Next')}
                      <ArrowRight aria-hidden />
                    </button>
                  ) : space.reading_only || space.quiz_pending ? (
                    <span className="eyebrow">{t('已到最后一张', 'Last card')}</span>
                  ) : (
                    <button
                      disabled={isPending}
                      className="primary"
                      onClick={() => mutate({ confirm_walkthrough: true })}
                    >
                      {t('学完本章，开始测验', 'Finish chapter and start quiz')}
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
            <Tutor space={space} prefill={prefill} />
          </div>
        )}
      </div>
    </section>
  )

  return (
    <Privacy value={{
      space: space.id,
      tutorAvailable: space.tutor_available,
      preview: previewHost, previewToken, setPreviewToken,
      sync: syncHost, offline, staleSources: !!sourceRefresh, jumpToCenter,
    }}>
      <div className="om-topbar-wrap">
        <div className="om-topbar">
          <div className="om-topbar-left">
            <button
              type="button"
              className="om-icon-btn om-desktop-only"
              aria-label={t('折叠左栏', 'Toggle sources')}
              aria-expanded={!leftCollapsed}
              aria-controls="om-pane-left"
              title={t('折叠/展开左栏 (Ctrl+B)', 'Toggle sources (Ctrl+B)')}
              onClick={() => setLeftCollapsed((v) => !v)}
            >
              <PanelLeft aria-hidden />
            </button>
            <div className="om-brand">
              <img src="/brand/color-logo.svg" alt="" width="32" height="32" />
              <span className="om-word">
                <img src="/brand/topbar-word.svg" alt="VeraFolio" width="90" height="29" />
                <img src="/brand/dark-word.svg" alt="VeraFolio" width="120" height="29" />
              </span>
              {ui === 'zh-CN' && <span>知隅</span>}
            </div>
            <div className="om-space-wrap">
              <select
                className="om-space-select"
                aria-label={t('切换学习空间', 'Switch space')}
                disabled={creating}
                value={space.id}
                onChange={(e) => void navigate({ search: { space: e.target.value } })}
              >
                {catalog.map((item) => (
                  <option key={item.id} value={item.id}>
                      {item.id === space.id && space.domain.pack && t(...packs.get(space.domain.pack)!.name) + ' · '}
                    {item.subject} · {item.chapter}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="om-space-add"
                aria-label={creatingSpace ? t('取消新建', 'Cancel creation') : t('新建空间', 'New space')}
                disabled={creating}
                aria-expanded={creatingSpace}
                onClick={() => toggleTopPanel('create')}
              >
                {creatingSpace ? <X aria-hidden /> : <Plus aria-hidden />}
                <span className="om-space-add-text">{creatingSpace ? t('取消', 'Cancel') : t('新建空间', 'New space')}</span>
              </button>
            </div>
            {!isDesktop && settings.trigger}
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
                  <span className="om-scope-label"><BookOpen aria-hidden />{t('当前范围', 'Scope')}</span>
                  <span className="om-scope-value">
                    {space.subject} · {space.chapter}
                  </span>
                  <span className="om-scope-count">
                    {coveredUnits}/{coverageEntries.length} <span>{t('单元', coverageEntries.length === 1 ? 'unit' : 'units')}</span>
                  </span>
                  {space.sprint && (
                    <span className="om-badge om-badge-warn">
                      {space.sprint.brief
                        ? t('单卡', 'One card')
                        : space.sprint.minutes
                          ? space.sprint.minutes + t(' 分钟', ' min')
                          : t('冲刺', 'Sprint')}
                    </span>
                  )}
                  {scopeOpen ? <ChevronUp aria-hidden /> : <ChevronDown aria-hidden />}
                </button>
              </div>

              <div className="om-topbar-right">
                <div className="om-segmented" role="group" aria-label={t('学习模式', 'Study mode')}>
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
                  title={t('10 分钟冲刺', '10 min sprint')}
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
                  <span className="om-sprint-label">
                    {space.sprint
                      ? space.sprint.brief
                        ? t('冲刺中 · 单卡', 'Sprint · One card')
                        : space.sprint.minutes
                          ? t('冲刺中 · ', 'Sprint · ') + space.sprint.minutes + t(' 分钟', ' min')
                          : t('冲刺中', 'In sprint')
                      : t('10 分钟冲刺', '10 min sprint')}
                  </span>
                </button>
                {(!server || server !== webOrigin) && (
                  <span className={(server ? 'om-desktop-only ' : 'om-sync-badge ') + backendBadge.tone}>{backendBadge.label}</span>
                )}
                <button
                  type="button"
                  className="om-icon-btn om-desktop-only"
                  aria-label={t('折叠右栏', 'Toggle review')}
                  aria-expanded={!rightCollapsed}
                  aria-controls="om-pane-right"
                  title={t('折叠/展开右栏 (Ctrl+J)', 'Toggle review (Ctrl+J)')}
                  onClick={() => setRightCollapsed((v) => !v)}
                >
                  <PanelRight aria-hidden />
                </button>
                {isDesktop && settings.trigger}
              </div>
            </div>

            {scopeOpen && (
              <div className="om-scope-panel" role="region" aria-label={t('学习范围', 'Study scope')}>
                <ul className="om-coverage" aria-label={t('学科覆盖范围', 'Subject coverage')}>
                  {coverageEntries.map(([name, chapters]) => {
                    const count = chapters.filter((c) => space.available_chapters?.includes(c)).length
                    const complete = count > 0 && count === chapters.length
                    return (
                      <li key={name} className={complete ? 'included' : ''}>
                        {complete ? <CircleCheck aria-hidden /> : <CircleDashed aria-hidden />}
                        <span className="shrink-0">
                          {complete ? t('已覆盖', 'Covered') : count ? t('部分覆盖', 'Partial') : t('未覆盖', 'Uncovered')}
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
          <div className="om-inline-bar" role="region" aria-label={t('新建学习空间', 'Create a space')}>
            <div className="om-inline-bar-inner">
              <SpaceCreateForm onCancel={() => setActiveTopPanel(null)} />
            </div>
          </div>
        )}

        {space.sprint ? (
          <section className="om-sprint-active" aria-label={t('冲刺状态', 'Sprint status')} ref={sprintBarRef} tabIndex={-1}>
            <div className="om-sprint-active-meta">
              <strong>
                {space.sprint.brief
                  ? t('单卡练习', 'One card')
                  : space.sprint.minutes
                    ? t('冲刺中 · ', 'Sprint · ') + space.sprint.minutes + t(' 分钟', ' min')
                    : t('按优先级冲刺', 'Priority sprint')}
              </strong>
              {space.sprint.minutes && <SprintClock space={space} />}
              <span>{t('原进度已保留，时间到后不会自动交卷。', 'Progress saved. The timer will not submit your work.')}</span>
            </div>
            <button
              disabled={isPending}
              onClick={() => {
                setMobilePane('center')
                mutate({ end_sprint: true })
              }}
            >
              {t('退出冲刺', 'Exit sprint')}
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

      {settings.drawer}
      <div className="om-mobile-switcher" role="group" aria-label={t('工作区切换', 'Workbench panes')}>
        {mobilePanes.map((pane) => (
          <button
            key={pane.id}
            type="button"
            className="om-mobile-pane-btn"
            aria-pressed={mobilePane === pane.id}
            onClick={() => setMobilePane(pane.id)}
          >
            {t(pane.label[0], pane.label[1])}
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
              <p role="status" className="om-offline-alert">{t('正在刷新学习内容…', 'Refreshing study materials…')}</p>
            ) : sourceRefresh ? (
              <div role="alert" className="om-offline-alert">
                {sourceRefresh === 'history' ? t('学习记录已删除', 'History deleted') : t('资料已变更', 'Materials updated')}{t('，暂时无法刷新学习内容。', '. Unable to refresh the study view.')}
                <button onClick={() => refreshWorkspace(sourceRefresh)}>{t('重试刷新', 'Retry refresh')}</button>
              </div>
            ) : offlineError && (
              <p role="alert" className="om-offline-alert">
                {t('离线作答中，连接恢复后可重试保存。', 'Working offline. Retry saving when reconnected.')}
              </p>
            )}
            {error && (
              <p role="alert" className="om-offline-alert om-error-alert">
                {error.message}
              </p>
            )}
          </div>
        )}

        <aside id="om-pane-left" className="om-pane-left" aria-label={t('资料与目录', 'Sources')}>
          {showSources ? (
            <section className="om-pane-section">
              <Materials workbench={space} open={(doc, page, quiz) => {
                const index = cards.findIndex(card => card.citation?.document_id === doc && card.citation.page === page)
                setMobilePane('center')
                if (quiz === 'visual' || index < 0 || (quiz && (space.reading_only || server))) {
                  setReview({ path: `/${space.id}/documents/${doc}/pages/${page}`, quiz })
                } else if (quiz) mutate({ quiz_document: doc })
                else mutate({ position: index })
              }} refresh={(doc, pages) => refreshWorkspace('materials', doc, pages)} />
            </section>
          ) : (
            <section className="om-pane-section">
              <p className="om-muted-note">
                {space.draft ? t('测验进行中，学习资料与章节目录已暂时隐藏。', 'Sources and outline are hidden during the quiz.') : t('冲刺进行中，可专注于当前优先任务。', 'Sprint in progress. Focus on your priorities.')}
              </p>
              {quizDock && <div ref={setProgressHost} />}
            </section>
          )}
          {showSources && card && (
            <section className="om-pane-section">
              <div className="om-section-header">
                <h2 className="om-section-title">
                  <List aria-hidden />
                  {t('本章目录', 'Chapter outline')}
                </h2>
                <span className="om-muted-note">{cards.length} {t('个考点', cards.length === 1 ? 'topic' : 'topics')}</span>
              </div>
              <nav className="om-outline" aria-label={t('本章目录', 'Chapter outline')}>
                {cards.map(({ topic }, index) => {
                  const masteryState = space.result?.summary.mastery[topic]
                  const badge = masteryState
                    ? { label: masteryLabel(t, masteryState), tone: masteryBadgeClass(masteryState) }
                    : space.material_space && space.candidate_topics.includes(topic)
                      ? { label: t('待练习', 'Practice due'), tone: 'om-badge om-badge-accent' }
                      : index === position && !space.practice && !space.quiz_pending
                        ? { label: t('阅读中', 'Reading'), tone: 'om-badge om-badge-accent' }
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
                  {t('本章考点', 'Chapter topics')}
                </h2>
                <span className="om-muted-note">{result.attempts.length} {t('个考点', result.attempts.length === 1 ? 'topic' : 'topics')}</span>
              </div>
              <nav className="om-outline" aria-label={t('本章考点', 'Chapter topics')}>
                {result.attempts.map(({ topic, question_id }) => {
                  const state = result.summary.mastery[topic]
                  const label = (
                    <>
                      <span className="truncate flex-1">{topic}</span>
                      {state && (
                        <span className={masteryBadgeClass(state) + ' om-topic-badge'}>
                          {masteryLabel(t, state)}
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
          {showReading && !sourceRefresh && !space.quiz_pending &&
            <button className="om-study-action" aria-expanded={showSummary} onClick={() => {
              setShowDeck(false)
              setShowSummary(true)
              jumpToCenter('study-summary')
            }}><NotebookText aria-hidden /> {t('资料信息汇总', 'Study summary')}</button>}
          {showSources && !sourceRefresh && !space.quiz_pending && space.material_space &&
            <Generate space={space} pending={isPending} start={generate_quiz =>
              mutate({ generate_quiz }, { onSuccess: () => jumpToCenter() })} />}
          {showSources && !sourceRefresh && !space.quiz_pending &&
            <button className="om-study-action" aria-expanded={showDeck} onClick={() => {
              setShowSummary(false)
              setShowDeck(true)
              jumpToCenter('flashcards')
            }}><Layers aria-hidden /> {t('生成闪卡', 'Create flashcards')}</button>}
          <section className="om-pane-section om-pane-footer">
            <div className="om-delete-actions">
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
            </div>
            {settings.trigger}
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
  const { t } = useLanguage()
  const [ready, setReady] = useState(!storageUnavailable)
  if (!ready)
    return (
      <main className="om-standalone">
        <h1>{t('连接 VeraFolio · 知隅', 'Connect to VeraFolio')}</h1>
        <p role="alert">{t('无法读取本机连接设置。可以使用本机资料库，或临时连接服务器。', 'Cannot read connection settings. Use local storage or connect temporarily.')}</p>
        <button type="button" onClick={() => setReady(true)}>{t('打开本地独立模式', 'Use standalone mode')}</button>
        <Connection open onReady={() => setReady(true)} />
      </main>
    )
  return (
    <>
      {storageUnavailable && server && (
        <p className="om-temp-banner wrap-anywhere">
          {t(`本次临时连接 ${server}，请在离开前确认作答已保存。`, `Temporary connection to ${server}. Check that your work is saved before leaving.`)}
        </p>
      )}
      <Workspace />
    </>
  )
}

function Workspace() {
  const { t } = useLanguage()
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
        {t('正在恢复本机草稿…', 'Restoring local draft…')}
      </p>
    )
  const space = error instanceof AccessDenied ? undefined : study.data ?? (error && offline.data)
  if (!error && !selected && catalog.data?.length === 0)
    return (
      <main className="om-standalone">
        <h1>{t('新建学习空间', 'Create a space')}</h1>
        <SpaceCreateForm />
        <HubSync catalog={[]} />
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
              ? server ? t('无法打开学习空间，请检查连接后重试。', 'Cannot open the space. Check your connection and retry.') : t('无法打开本机资料库。', 'Cannot open the local vault. ') + error.message
              : t('学习空间不存在', 'Space not found')}
        </p>
        <Connection open={!!error} />
        <a className="inline-flex items-center underline" href="/">
          {t('返回学习空间', 'Back to spaces')}
        </a>
      </main>
    )
  if (!space)
    return (
      <p role="status" className="om-status-screen">
        {t('正在打开学习空间…', 'Opening space…')}
      </p>
    )
  return <Chapter key={space.id} space={space} catalog={catalog.data ?? [space]} offlineError={error} />
}

createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={client}>
    <LanguageProvider><RouterProvider router={router} /></LanguageProvider>
  </QueryClientProvider>,
)
