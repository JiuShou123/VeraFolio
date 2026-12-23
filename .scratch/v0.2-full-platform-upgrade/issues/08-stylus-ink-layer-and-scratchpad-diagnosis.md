# 08: Stylus Digital Ink (InkLayer Passage Markup & Scratchpad Step Diagnosis)

**What to build:** A student studying with a stylus on a Windows or Android tablet (or mouse/touch toggle on desktop) can highlight and write directly over **SourceDocument** passages via **InkLayer**, and open an expandable in-flow **Scratchpad** beside any active **Question** to work out math, logic, or pointer derivations by hand. Strokes respond to pen pressure, reject palm scrolling while pen mode is armed (`touch-action: none`), commit to **LocalVault** in under `50ms`, and synchronize across devices via **SyncEnvelope**. When stuck on a derivation, the student can click *"diagnose handwritten steps"* on the **Scratchpad** (after **OutboundConsent** preview of the rasterized snapshot and question stem) to receive targeted step-level feedback without altering deterministic **MasteryState**.

**Blocked by:** 01: LocalVault Standalone Storage & Cross-Language LearningLedger Parity, 04: Observable Multi-Format Ingestion, Embedded Figure Extraction & Single-File Recovery, 06: SyncEnvelope HLC Event-Log Engine & FastAPI Sync Hub

**Status:** ready-for-agent

- [ ] **InkLayer** anchors vector strokes (`points`, `pressure`, `tool`, `color`, `width`) to exact `(space_id, document_id, unit_index)` targets without mutating underlying text, supporting pen, highlighter, stroke eraser, undo, redo, and clear inside an in-flow toolbar (never floating over passage text).
- [ ] **Scratchpad** opens inline beside or below any active **Question** (quiz, practice, or remediation **VariantQuestion**), preserves handwritten work across reloads and **Attempt** review, and enforces `touch-action: none` while pen drawing is active so palm contact does not scroll the viewport mid-stroke (Seam 5).
- [ ] **InkLayer** and **Scratchpad** stroke batches persist in **LocalVault**, emit **SyncEnvelope** records so tablet annotations appear on desktop after sync, and cascade-delete cleanly when their parent **SourceDocument** or **Space** is deleted (Seam 1 and Seam 2).
- [ ] Clicking *"诊断手写步骤"* previews the exact PNG snapshot and prompt context behind **OutboundConsent**, returns step-specific derivation feedback when approved, and never mutates **Attempt** scores or **MasteryState** (Seam 4 and Seam 5).
- [ ] Playwright E2E tests dispatch synthetic `PointerEvent` sequences (`pointerType: 'pen'` with varying `pressure`) on both **InkLayer** and **Scratchpad**, verifying stroke rendering, eraser/undo, and reload persistence across `1440x900` and `360x800` viewports (Seam 5).
