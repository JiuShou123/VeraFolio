# 18: Adaptive Reading and Tutoring

**What to build:** Let learners follow a long conversation, inspect its context and revise notes while keeping their place in the source. Apply the [shared constraints](../spec.md) and consult DeepTutor's `globals.css`, `modern.css` and the components named below.

**Blocked by:** 17: VeraFolio · 知隅 Workbench Redesign

**Status:** ready-for-agent

## Acceptance Criteria

- [ ] Core content responds to actual pane width via `@container` as side panes open and close. Semantic tokens cover Cream (warm paper), Dark (graphite), Snow (minimal white) and Glass (restrained translucency), with cobalt, jade and warm gold accents. Reading and handwriting surfaces stay opaque in every theme.
- [ ] `TurnNavigator` shows small ticks along the left of long conversations. Hover previews the question. Alt+Up and Alt+Down jump between questions. Narrow panes hide only the ticks and keep keyboard navigation.
- [ ] `QueuedMessages` lets the learner compose and queue a follow-up during streaming, see its status and withdraw it before dispatch.
- [ ] `ContextBudgetChip` shows a 16px ring. Opening it reveals estimated token counts and proportions for the system prompt, memory, materials and messages.
- [ ] `AskUserOptions` previews structured `ask_user` cards as they stream, supports single choice, multiple choices and free text, then collapses the submitted response into a read-only summary.
- [ ] `AnnotationPopover` stays beside the desktop selection and within the viewport at every edge. Below 768px it opens a bottom drawer that avoids the Android selection menu and supports dragging down to dismiss.
- [ ] `ReaderDisplayControls` adjust font size, serif or sans serif type, line width from 48 to 104ch and paper color. One action resets the reading preferences.
- [ ] Clicking a PDF illustration opens `PdfImageZoomOverlay`. Render only the high-resolution crop from its normalized bounding box, with panning and 1x to 4x zoom. Never rasterize the whole page for this view.
- [ ] `MemoryGraph` renders **LearnerMemory** as a pannable, zoomable SVG with L3 at the center, L2 in the middle ring and L1 outside. Layer toggles control visibility. Hover highlights evidence edges up to two hops away.
- [ ] `NoteInlineReviews` displays each proposed AI change below the original **StudySummary** or note paragraph as an inline diff. Accept applies that change, reject leaves the original intact and further discussion keeps the proposal pending. `NoteCompanion` anchors follow-ups to the selected line. No proposal overwrites text without acceptance.
- [ ] Exercise these behaviors through the agreed seams and inspect actual desktop and mobile captures in both languages, including pane resizing, all four themes, keyboard use and touch interactions.
