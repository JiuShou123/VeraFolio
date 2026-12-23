# VeraFolio · 知隅

VeraFolio keeps one study task in the center. While reading, learners can turn a page, check a quotation or write in the margin. A quiz replaces the source list with answer progress. The first item in the review queue takes the learner to the relevant question and its next practice action.

The layout follows the reading and appearance views of DeepTutor at `37d9d98`. VeraFolio uses its own wordmark, icons, colors and React controls. The same workbench runs in the browser and in the Windows and Android clients.

## Color and type

The shared tokens live in [styles.css](web/src/styles.css). Choose System, Light or Dark in Settings > Appearance. System follows changes on the device. An explicit choice applies before the next page paints and stays local to the device.

| Role | Token | Light | Dark |
| --- | --- | --- | --- |
| Paper | `--bg-canvas` | `#FAFAF9` | `#0B0F17` |
| Reading page and forms | `--bg-surface` | `#FFFFFF` | `#111827` |
| Sidebars and answer rows | `--bg-sidebar` | `#F8F8F7` | `#0E1420` |
| Selected row | `--bg-hover` | `#ECECEA` | `#222D40` |
| Divider | `--border` | `#E7E7E5` | `#293348` |
| Text | `--ink-primary` | `#131C2E` | `#F3F4F6` |
| Annotations | `--ink-muted` | `#5C6068` | `#A9B4C6` |
| Main action and keyboard focus | `--accent` | `#1D4ED8` | `#60A5FA` |
| Text on main action | `--btn-primary-fg` | `#FFFFFF` | `#131C2E` |
| Citation, verified or ready | `--status-ok-fg` | `#0F766E` | `#34D399` |
| Uncertainty, attention or sprint | `--status-warn-fg` | `#92400E` | `#FBBF24` |
| Error or unresolved conflict | `--status-err-fg` | `#B91C1C` | `#F87171` |

Use explicit text with every status. Let spacing and 1px dividers separate the reading page from its tools. Use 7px corners on controls and up to 12px on grouped content such as a source or conflict notice. Keep the page itself borderless. In sandboxed widgets, controls and semantic SVG colors follow the theme. Rendered plots and diagrams with their own colors retain a light drawing surface.

| Use | Local typefaces | Size and spacing |
| --- | --- | --- |
| Titles | Segoe UI, Microsoft YaHei UI, PingFang SC, Noto Sans CJK SC, system sans | 26px desktop, 20px mobile reading title, weight 600 |
| Section headings and controls | Same sans family | 14px with 12px to 13px annotations |
| Reading, question text and quotations | Georgia, Noto Serif SC, Songti SC, Noto Serif CJK SC, STSong, SimSun, system serif | 17px desktop, 16px mobile prose, 15px quotations, 1.75 line height for prose |
| Progress, timers and counts | Tabular figures in the surrounding family | Keep a stable width when counts change |
| Formulas, code and batch answers | Consolas, Liberation Mono, system monospace | 14px code, 16px answer input. Wide formulas scroll within their block. |

Load fonts from the device. Use the approved local vector logo with the VeraFolio wordmark and show 知隅 in the Chinese interface. Keep the bilingual window title when the interface language changes. Study material retains its original language. The model output preference is independent.

## Workbench

At 1100px and wider the toolbar occupies one 52px row. The brand aligns with the sources pane. A space selector, new-space action and scope summary precede the study modes, sprint, connection status and settings. Scope and sprint controls expand in the document flow.

- **Sources, 272px.** Keep file selection, paste, drag and drop, import progress, retry, page exclusions and linked folders near the material list. Each chapter row names its topic and shows the current step or mastery state. Place study summaries, custom quizzes and flashcards below the outline. The bottom-left and top-right settings controls open the same view.
- **Study, flexible width.** Center a continuous page with a 760px maximum measure. Keep the pen controls above the text, the citation and worked steps beside their passage, then page progress between Previous and Next. Keep selection actions, tutor follow-ups, flashcards and dismissible study prompts in flow. Show the scratchpad with the question it belongs to.
- **Evidence and ledger, 340px.** The first tab shows the quotation, figures and interactive steps. Use the ledger to inspect mastery, convention conflicts, retest evidence and the review queue. The third tab covers sync, consent and memory. Keep domain-specific practice in its DomainPack.
- **Quiz and review.** Hide source text and teaching diagrams while answering. On desktop, question links and progress occupy the left pane. The right pane holds the batch answer sheet. When a learner collapses that pane or uses a small screen, place the sheet above the questions. After submission, focus the summary. From a review link, focus the question, then let Tab reach the dispute control when available.

Below 1100px keep the brand, space and settings on a 52px row and move scope, modes and sprint to a 46px row. Use the three in-flow segments Sources, Study and Review to show one pane at a time. On a 360px display allow 16px on either side of the text. Keep the first lesson's Next button and the first quiz question with its choices visible without scrolling.

Both avatar buttons open the same profile. The first character of the display name appears in the avatar. The name and study goal stay on this device. Keep the two language selectors side by side so learners can see which language each controls.

Search in Settings filters the categories as you type. Enter opens the first result and focuses a matching field when one is visible. Escape clears the search in the navigation area. With an empty search, Escape returns focus to the control that opened Settings. Review the exact material and provider before allowing an external request.

## Interaction and verification

- Give actions a 44px minimum target on both axes. Pair checkboxes and radios with their labels. Keep controls above or below the content they affect, with safe-area padding on all four sides. Show focus outlines, selected states and labels for icon buttons.
- Use Ctrl+B and Ctrl+J to collapse or restore desktop panes. Ctrl+Enter in the desktop answer field submits a valid sheet. Arrow keys move between evidence tabs and through execution steps. Honor reduced motion and keep local selection feedback under 200ms.
- Use Pointer Events for pen pressure and a separate scroll mode for touch. Keep undo and redo apart from the clear action. Aim for under 50ms to commit a local stroke.
- Exercise the workbench through Playwright at 1440 × 900 and 360 × 800. Run `uv run --locked --no-env-file scripts/check.py web` with Chrome. [Reading checks](web/tests/standalone-workbench.spec.ts) capture both languages and themes, verify the sample space name fits and restore the reading position after a source check. [Quiz checks](web/tests/standalone-quiz-layout.spec.ts) cover question visibility, answer progress, keyboard review and variant practice.

## Reviewed browser captures

These Chrome captures use the built-in stack and queue lesson in standalone mode. Review at both widths found a clipped space name, small outline labels and a repeated chapter name in the toolbar. The revised toolbar shows the chapter once and gives the mobile selector room for its arrow. A separate review moved the scratchpad after the practice action so the learner can see that action on the first screen after jumping to a mistake.

| View | Light | Dark |
| --- | --- | --- |
| Desktop | [1440 × 900](docs/assets/desktop-workbench.png) | [1440 × 900](docs/assets/desktop-workbench-dark.png) |
| Mobile | [360 × 800](docs/assets/mobile-workbench.png) | [360 × 800](docs/assets/mobile-workbench-dark.png) |

The first mobile profile capture showed only half of the output language selector. The revised layout fits both selectors and all three theme previews on their respective screens. The [settings checks](web/tests/standalone-personal.spec.ts) use fictional names and goals, exercise keyboard search and verify that the language controls fit in both languages.

| Settings | Desktop, Chinese, light | Mobile, English, dark |
| --- | --- | --- |
| Profile | [1440 × 900](docs/assets/desktop-profile.png) | [360 × 800](docs/assets/mobile-profile-dark.png) |
| Appearance | [1440 × 900](docs/assets/desktop-appearance.png) | [360 × 800](docs/assets/mobile-appearance-dark.png) |
