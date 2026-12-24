# 18: Adaptive Reading and Tutoring

**What to build:** Let learners follow a long conversation, inspect its context and revise notes while keeping their place in the source. Apply the [shared constraints](../spec.md) and consult DeepTutor's `globals.css`, `modern.css` and the components named below.

**Integration baseline:** [Workbench redesign](../../v0.2-full-platform-upgrade/issues/17-verafolio-workbench-redesign.md). This issue is part of the [combined v0.3.0 release](../spec.md).

**Status:** resolved

## Acceptance Criteria

- [x] Core content responds to actual pane width via `@container` as side panes open and close. Semantic tokens cover Cream (warm paper), Dark (graphite), Snow (minimal white) and Glass (restrained translucency), with cobalt, jade and warm gold accents. Reading and handwriting surfaces stay opaque in every theme.
- [x] `TurnNavigator` shows small ticks along the left of long conversations. Hover previews the question. Alt+Up and Alt+Down jump between questions. Narrow panes hide only the ticks and keep keyboard navigation.
- [x] `QueuedMessages` lets the learner compose and queue a follow-up during streaming, see its status and withdraw it before dispatch.
- [x] `ContextBudgetChip` shows a 16px ring. Opening it reveals estimated token counts and proportions for the system prompt, memory, materials and messages.
- [x] `AskUserOptions` previews structured `ask_user` cards as they stream, supports single choice, multiple choices and free text, then collapses the submitted response into a read-only summary.
- [x] `AnnotationPopover` stays beside the desktop selection and within the viewport at every edge. Below 768px it opens a bottom drawer that avoids the Android selection menu and supports dragging down to dismiss.
- [x] `ReaderDisplayControls` adjust font size, serif or sans serif type, line width from 48 to 104ch and paper color. One action resets the reading preferences.
- [x] Clicking a PDF illustration opens `PdfImageZoomOverlay`. Render only the high-resolution crop from its normalized bounding box, with panning and 1x to 4x zoom. Never rasterize the whole page for this view.
- [x] `MemoryGraph` renders **LearnerMemory** as a pannable, zoomable SVG with L3 at the center, L2 in the middle ring and L1 outside. Layer toggles control visibility. Hover highlights evidence edges up to two hops away.
- [x] `NoteInlineReviews` displays each proposed AI change below the original **StudySummary** or note paragraph as an inline diff. Accept applies that change, reject leaves the original intact and further discussion keeps the proposal pending. `NoteCompanion` anchors follow-ups to the selected line. No proposal overwrites text without acceptance.
- [x] Exercise these behaviors through the agreed seams and inspect actual desktop and mobile captures in both languages, including pane resizing, all four themes, keyboard use and touch interactions.

## Answer

阅读与对话按实际栏宽调整。选段讨论跟随原文，局部查看 PDF 插图，笔记逐段确认后才改动。汇总等工具收进[二级卡片页](../../../Aesthetics/References/README.md#tools)，保留阅读位置与草稿。

## Comments

2026-12-24 · 长追问、屏幕键盘和目录滚动均有独立复现。工具页从资料栏底部打开。[验收记录](../verification.md#reading)
