# 09: Inline Selection MicroTutorThread, TTS Read-Aloud & Outline-First StudySummary with Source-Drift Alerts

**What to build:** While reading a **SourceDocument** passage, walkthrough card, or **StudySummary**, selecting any sentence or formula exposes a compact in-flow action bar (`微追问 | 朗读 | 转闪卡`) that opens an anchored **MicroTutorThread** (`Little Tutor`) in the Right Pane or inline collapsible card without polluting the main session history, and reads selected passages aloud via Web Speech / configured TTS with an explicit Stop control. For chapter consolidation, generating a **StudySummary** proposes an editable section outline first for student approval, compiles typed, **Citation**-backed blocks (core definitions, textbook conventions, formulas, and boundary pitfalls), and flags affected sections with a source-drift indicator whenever underlying **SourceDocument** units are updated or excluded.

**Blocked by:** 02: Collapsible Corner Profile/Settings Hub, ReadinessMatrix, Main/Task Models & Dual-Axis i18n, 04: Observable Multi-Format Ingestion, Embedded Figure Extraction & Single-File Recovery

**Status:** ready-for-agent

- [ ] Selecting text or a formula in reading or summary cards surfaces an accessible in-flow action bar (`微追问 | 朗读`) without auto-playing audio or triggering an unrequested LLM call (Seam 5).
- [ ] Opening a **MicroTutorThread** anchors the conversation to the exact `(document_id, unit_index, quote)` span, persists inside **LocalVault**, and keeps local clarifications separate from the main session stream (Seam 2 and Seam 5).
- [ ] Clicking `朗读` synthesizes speech only for the selected span using browser SpeechSynthesis or a configured TTS provider and stops immediately when `停止` is clicked.
- [ ] **StudySummary** generation presents a modifiable outline before compiling full typed blocks (definitions, conventions, formulas, pitfalls), links every claim to an active **Citation** (respecting **ExcludedPage** rules), and marks sections stale with a one-click refresh prompt when source unit fingerprints change (Seam 2, Seam 4, and Seam 5).
