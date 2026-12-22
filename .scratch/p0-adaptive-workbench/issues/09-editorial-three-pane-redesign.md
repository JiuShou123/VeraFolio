# 09: Editorial Three-Pane Workbench Redesign (Variant A)

**What to build:** A student opening OpenMind on Web, the Windows App, or the Android App sees the Variant A "Editorial Academic Stone" workbench instead of the current green card layout. A single-row top bar holds the **Space** selector (with an inline create action), a compact **Scope** summary trigger, a one-row three-option **StudyMode** segmented control, and the sprint toggle. **SourceDocument** management moves from the bottom of the center column into the left Sources & Outline pane. The center Focus Stage shows one task at a time inside a reading measure of at most `760px`. The right pane becomes three tabs: evidence and diagrams, mastery ledger, and model and privacy (which hosts the existing server connection and sync panel). On `360px` screens and the Android App, an in-flow three-segment switcher replaces stacked panes and the layout respects device safe areas. Behaviour, data, and stored drafts are unchanged; only presentation and placement change.

**Blocked by:** 08: Tauri v2 Windows & Android Packaging & Dual-Viewport Quality Acceptance

**Status:** resolved

**Visual contract (context pointers):**
- Chosen design: Variant A, `OpenMind-多端高保真视觉稿/variant-a-editorial.html` with `shared/openmind-base.css` and `shared/openmind-app.js` on branch `prototype/ui-variants` (read via `git show prototype/ui-variants:<path>`). Read `DESIGN-HANDOFF.md` and `DESIGN-MANIFEST.json` in the same folder first.
- Token and layout rules: `DESIGN.md`. Where the export and `DESIGN.md` disagree, `DESIGN.md` wins.
- The export's review chrome is not product UI: the review bar, variant links, platform switcher, viewport stage, simulated keyboard toggle, and preview captions stay out of production code.

**Boundaries:**
- Presentation and placement only, in `web/src/**` styles and components. Server code, the API module, and the offline storage module keep their contracts unchanged. Ticket 08's connection and sync component is moved and restyled, never rebuilt.
- System font stacks only (no web font downloads, so the Tauri shells stay offline-capable). No new runtime dependencies.

- [x] The top bar renders as one row at `1440 × 900` (`48px–52px` tall) with the **Space** selector and inline create action, a **Scope** summary trigger that opens an inline editor instead of listing every sub-unit in the bar, a one-row three-option **StudyMode** segmented control (`先学后测 | 直接测 | 逐题练`) exposing `aria-pressed`, and the sprint toggle.
- [x] **SourceDocument** import, scan-page paste recovery, **ExcludedPage** toggles, and search live in the left pane above the chapter outline; the center column no longer ends with the materials section.
- [x] The center Focus Stage content never exceeds `760px` and shows walkthrough cards, the **BatchAnswerSheet**, remediation **VariantQuestion** cards, and inline AI follow-up with every action in normal document flow.
- [x] The right pane exposes three keyboard-operable tabs (`证据与图示`, `掌握账本`, `模型与隐私`) with correct tab semantics; topic-declared diagrams mount only in the first tab, and the connection and sync panel from ticket 08 lives in the third.
- [x] At `360 × 800`, an in-flow three-segment switcher (`资料与目录 | 学习主区 | 证据与账本`) sits under the header, every interactive target is at least `44px` tall, and the root layout pads `env(safe-area-inset-top)` and `env(safe-area-inset-bottom)`.
- [x] Palette, radii, and type match Variant A tokens; every status keeps a text label beside its colour; wide formulas scroll inside their own block; `:focus-visible` stays visible.
- [x] No horizontal overflow at any viewport in the handoff matrix (`360×800`, `390×844`, `430×932`, `600×960`, `820×1180`, `1024×768`, `1366×768`, `1440×900`, `1920×1080`), checked by one parameterized Playwright test that also saves a screenshot per viewport for comparison with the export.
- [x] Every existing Playwright assertion still passes at `1440 × 900` and `360 × 800`. Locator steps may change (for example, opening a tab before reading its content), but no assertion is removed or weakened.
- [x] CSS rules made unused by the redesign are deleted.

## Comments

- Merge `8ec1012` has the same Git tree as reviewed commit `2f89a3d`. Both reviews found zero remaining required changes.
- `uv run --locked scripts/check.py web` passed TypeScript, Vite and Chrome checks on the merged tree. At 1440 × 900, 98 tests passed and one mobile-only test was skipped. At 360 × 800, 85 passed and 14 were skipped (five desktop-only tests and nine matrix cases run once). No tests failed.
- All nine viewport checks passed without horizontal overflow. Each screenshot in `web/test-results/redesign-matrix/` matched its pre-merge counterpart byte for byte. All 50 selections per viewport showed feedback within 200 ms.
