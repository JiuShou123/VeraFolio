# OpenMind Design System (`DESIGN.md`)

OpenMind is a subject-agnostic adaptive learning workbench for Web, Windows, and Android. Its visual voice combines an editorial academic reader with a NotebookLM-style three-pane study workspace: calm, legible for long sessions, and strict about separating source management, active study, and verifiable evidence.

## 1. Visual Tokens

### Palette
- **Canvas background**: `#FAFAF9` (warm stone paper, reduces glare during long study sessions).
- **Primary surface (Focus Stage & cards)**: `#FFFFFF`.
- **Secondary surface (Left & Right sidebars, subtle wells)**: `#F4F4F2`.
- **Hairline border**: `#E5E5E0` (`1px solid`).
- **Primary ink & primary button fill**: `#18181B` (hover `#27272A`).
- **Secondary / muted ink**: `#57534E`.
- **Academic accent (active state, focus indicator, citation highlight)**: `#1D4ED8` (soft tint `#EFF6FF`).
- **Semantic status (always paired with explicit text labels, never color-only)**:
  - Verified / Mastered / Ready: text `#15803D`, surface `#F0FDF4`, border `#BBF7D0`.
  - Uncertain / Hint-aided / Local Fallback / Sprint: text `#B45309`, surface `#FFFBEB`, border `#FDE68A`.
  - Needs remediation / Conflict / Blocked / Error: text `#B91C1C`, surface `#FEF2F2`, border `#FECACA`.

### Typography & Geometry
- **Body font**: `Inter, "PingFang SC", "Microsoft YaHei", "Segoe UI", sans-serif`.
- **Reading prose**: `15.5px` (`15px` on `360px` mobile), line-height `1.75`, max reading measure `760px`.
- **Code, formulas, pointers, batch answer shorthand**: `"JetBrains Mono", Consolas, monospace`; wide formulas use `overflow-x: auto` inside their own block.
- **Radii**: `8px` for controls and badges, `10px-12px` for cards and panels (avoid bulky `20px+` corners).
- **Elevation**: Flat hierarchy driven by surface contrast and `1px` borders; avoid heavy drop shadows.

## 2. Layout Architecture

### Top Bar (`52px` single-row on desktop)
- **Left**: Compact `OpenMind` mark + **Space** selector (showing optional mounted **DomainPack** badge) with inline `+` action to create any subject space.
- **Center**: Active **Scope** summary (current chapter and configurable sub-unit coverage; clicking opens an inline editor or popover instead of spilling tags across the header).
- **Right**: Single-row 3-option **StudyMode** segmented control (`先学后测 | 直接测 | 逐题练`), `10 分钟冲刺` toggle, compact sync-state pill (`本地独立 | 已同步 | 待同步`), and a **`32px` circular Profile/Settings avatar/icon trigger** (minimal at rest, expands the global drawer on click).

### Desktop Three-Pane Grid (`>= 1100px`)
1. **Left Pane (`260px`, collapsible): Sources & Outline**
   - **Top section**: **SourceDocument** management (multi-format upload for `.pdf/.docx/.pptx/.xlsx/.md/.epub/.xmind/.mm/.opml/.png/.jpg`, Windows local-folder link, live per-file stage progress bar `读取 -> 解析 -> 提取插图 -> 切块 -> 向量化 -> 就绪`, single-failed-file retry/remove, **ExcludedPage** toggles, and immediate *"进入精读"* / *"直接测验"* actions).
   - **Middle section**: Chapter outline, **Topic** list with text status badges, and quick generators (**StudySummary**, **GeneratedQuiz**, **FlashcardDeck** `.apkg` export).
   - **Bottom footer**: Matching **`32px` compact Profile/Settings avatar/icon trigger** (showing avatar/icon only at rest; clicking opens the same unified Profile, Settings, **ReadinessMatrix**, Middleware, Sync, **LearnerMemory**, Skills, and About drawer as the top-right trigger).
2. **Center Pane (`minmax(0, 1fr)`, inner content `max-width: 760px`): Focus Stage**
   - Optional top in-flow **ProactiveBrief** card (calm, 1-click dismissible, citing concrete **MasteryState** or **LearnerMemory** evidence; never a modal popup).
   - Primary task surface: chapter walkthrough / **StudySummary** blocks (with optional **InkLayer** pen annotation and inline **InteractiveWidget** / **ExecutionTraceDiagram** frames), **BatchAnswerSheet** quiz, **VisualPractice** figure card, or remediation **VariantQuestion** paired with an expandable in-flow **Scratchpad** canvas.
   - Selecting any text or formula exposes a compact in-flow selection bar (`微追问 | 朗读 | 转闪卡`) opening an anchored **MicroTutorThread** without disturbing the main stream.
   - Every action control sits inside normal document flow at the card or toolbar header/footer. Never use floating bottom toolbars that overlap text, options, or formulas.
3. **Right Pane (`340px-380px`, collapsible, tabs): Studio & Evidence**
   - **Tab 1 (`证据与图示`)**: Inline **Citation** viewer (text + extracted source figures), active **MicroTutorThread** panel, and topic-declared or sandboxed **InteractiveWidget** / **ExecutionTraceDiagram** stepper.
   - **Tab 2 (`掌握账本`)**: Replay-derived **MasteryState** table (plus optional **DomainPack** views such as 408 four-course heatmap or Guokao module pace), **IndependentRetestPassRate**, **ConventionConflict** alerts, and **RemediationQueue** entry.
   - **Tab 3 (`同步与记忆`)**: **LocalVault** & **SyncEndpoint** quick status, per-space **OutboundConsent** controls, active `SKILL.md` playbooks, and inspectable/editable `L1/L2/L3` **LearnerMemory** (`LearnerProfile.md`).

### Stylus & Digital Ink Ergonomics (`InkLayer` & `Scratchpad`)
- Use standard `PointerEvents` (`pointerType === 'pen'` pressure-modulated stroke width, palm rejection via `touch-action: none` on the active ink surface while pen mode is armed, and explicit scroll/pan mode switch for touch users).
- Keep the pen bar compact and in-flow (`钢笔 | 荧光笔 | 橡皮 | 撤销 | 清空 | 诊断手写步骤`), never floating over passage lines or answer choices.

### Mobile Single-Column Layout (`360px` viewport & Android App)
- Directly beneath the compact header, render an **in-flow 3-segment switcher** (`资料与目录` | `学习主区` | `证据与账本`).
- Minimum interactive target height: `44px`. Reserve mobile safe areas (`env(safe-area-inset-top)` and `env(safe-area-inset-bottom)`).
- Android launches directly into standalone **LocalVault** mode with zero required server URL, while exposing one-tap WebDAV/S3 or FastAPI Hub sync setup inside the Settings drawer.

## 3. Non-Negotiable Engineering & Accessibility Contracts

1. Preserve all semantic accessibility hooks tested by Playwright (`role="alert"`, `aria-pressed`, `aria-current`, `aria-expanded`, `<fieldset>`/`<legend>`, keyboard focus management, visible `:focus-visible` outlines, `<title>`/`<desc>` on SVGs, and `Reset` + `aria-label` on **InteractiveWidget** frames).
2. Keep all controls in normal document flow across `1440 x 900` and `360 x 800`, ensure `<200ms` local selection feedback (`<50ms` local ink stroke commit), support live `zh-CN` / `en-US` UI switching, and verify zero regressions with `uv run --locked scripts/check.py web`.
