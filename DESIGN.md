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
  - Verified / Mastered: text `#15803D`, surface `#F0FDF4`, border `#BBF7D0`.
  - Uncertain / Hint-aided / Sprint: text `#B45309`, surface `#FFFBEB`, border `#FDE68A`.
  - Needs remediation / Conflict / Error: text `#B91C1C`, surface `#FEF2F2`, border `#FECACA`.

### Typography & Geometry
- **Body font**: `Inter, "PingFang SC", "Microsoft YaHei", "Segoe UI", sans-serif`.
- **Reading prose**: `15.5px` (`15px` on `360px` mobile), line-height `1.75`, max reading measure `760px`.
- **Code, formulas, pointers, batch answer shorthand**: `"JetBrains Mono", Consolas, monospace`; wide formulas use `overflow-x: auto` inside their own block.
- **Radii**: `8px` for controls and badges, `10px–12px` for cards and panels (avoid bulky `20px+` form-card corners).
- **Elevation**: Flat hierarchy driven by surface contrast and `1px` borders; avoid heavy drop shadows.

## 2. Layout Architecture

### Top Bar (`52px` single-row on desktop)
- **Left**: Compact `OpenMind` mark + **Space** selector with inline `+` action to create any subject space.
- **Center**: Active **Scope** summary (current chapter and configurable sub-unit coverage; clicking opens an inline editor or popover instead of spilling tags across the header).
- **Right**: Single-row 3-option **StudyMode** segmented control (`先学后测 | 直接测 | 逐题练`) + `10 分钟冲刺` toggle button.

### Desktop Three-Pane Grid (`>= 1100px`)
1. **Left Pane (`260px`, collapsible): Sources & Outline**
   - Top section: **SourceDocument** management (PDF upload, raw text paste, scan-page paste recovery, **ExcludedPage** toggles). Materials live here rather than cluttering the bottom of the center column.
   - Bottom section: Chapter outline and **Topic** list with compact text status badges.
2. **Center Pane (`minmax(0, 1fr)`, inner content `max-width: 760px`): Focus Stage**
   - Displays one primary task at a time: chapter walkthrough cards (with in-place step expansion), inline **BatchAnswerSheet** quiz, remediation **VariantQuestion** card with **TwoStepHint**, or inline AI follow-up stream.
   - Every action control sits inside normal document flow at the card footer. Never use floating bottom toolbars that overlap text, options, or formulas.
3. **Right Pane (`340px–380px`, collapsible, 3 tabs): Studio & Evidence**
   - **Tab 1 (`证据与图示`)**: Inline **Citation** viewer with highlighted page passages; mounts optional topic-declared interactive diagrams (such as the circular-queue stepper) only when the active topic declares one.
   - **Tab 2 (`掌握账本`)**: Replay-derived **MasteryState** table, **IndependentRetestPassRate** summary, **ConventionConflict** suspension alerts, and direct jump into **RemediationQueue**.
   - **Tab 3 (`模型与隐私`)**: Per-space **OutboundConsent** status, transmission snippet preview, and backend connection status.

### Mobile Single-Column Layout (`360px` viewport & Android App)
- Directly beneath the compact header, render an **in-flow 3-segment switcher** (`资料与目录` | `学习主区` | `证据与账本`) so users switch panes without scrolling across stacked panels and without floating bars covering content.
- Minimum interactive target height: `44px`.
- Reserve mobile safe areas (`env(safe-area-inset-top)` and `env(safe-area-inset-bottom)`) so header controls and bottom footer buttons never collide with Android status bars or system gesture navigation.
- When the Android soft keyboard opens on the **BatchAnswerSheet** input or AI follow-up input, keep the parsed preview and submit action reachable in document flow without fixed overlays covering the active field.

### Three-Platform Shell Surfaces (Web, Windows App, Android App)
One shared React + Vite codebase serves all three targets (`ADR-0001`), with explicit visual affordances per target:
- **Web (`1440 × 900` & responsive)**: Runs cleanly inside a browser tab with default same-origin or local API connection and clean URL routing.
- **Windows Desktop App (`Tauri v2`)**: Compact desktop workbench chrome (`48px–52px` top bar, crisp hairline panes, keyboard-first shortcuts for pane collapse and quiz submission, and a visible backend status indicator for localhost vs. remote server).
- **Android App (`Tauri v2`)**: First-class **Server Connection & Sync** panel inside the `模型与隐私` tab (or quick-access gear in the header) for configuring the self-hosted `Server URL`, optional `ACCESS_TOKEN`, one-tap connectivity check, and explicit local IndexedDB sync states (`已同步` / `离线暂存` / `尚未保存，点此重试`).

## 3. Non-Negotiable Engineering & Accessibility Contracts

When translating visual mockups into `web/src/`:
1. Preserve business logic and persistence modules (`web/src/api.ts`, `web/src/drafts.ts`) without changing API contracts.
2. Preserve all semantic accessibility hooks tested by Playwright (`role="alert"`, `aria-pressed`, `aria-current`, `aria-expanded`, `<fieldset>`/`<legend>`, keyboard focus management, visible `:focus-visible` outlines).
3. Keep all controls in normal document flow across `1440 × 900` and `360 × 800`, ensure `<200ms` local selection feedback, and verify zero regressions with `uv run --locked scripts/check.py web`.
