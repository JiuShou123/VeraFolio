# VeraFolio · 知隅 v0.2.0: Standalone Local-First Workbench, Cross-Device Sync, Multimodal Ingestion, Stylus Ink, Interactive Visuals & Exam DomainPacks

**Status:** ready-for-agent  
**Roadmap Context Pointer:** `docs/roadmap-v0.2.md` and `docs/adr/0004` through `0007`.

## Problem Statement

Hands-on desktop and mobile evaluation of `v0.1.0` surfaced seven concrete gaps that must all be resolved together in `v0.2.0`:
1. **No standalone client autonomy or serverless cross-device sync**: Windows `.exe`, Android `.apk`, and Web cannot operate without a live FastAPI + PostgreSQL server, forcing mobile users into a server-URL wall and offering no conflict-free way to sync across PC and tablet via WebDAV/S3 or a local hub.
2. **Missing corner Profile/Settings triggers, middleware choice & bilingual controls**: Global profile, settings, middleware selection (Vector DB, Embedding API, Main vs. Task LLM), capability diagnostics, and language toggles lack compact bottom-left and top-right avatar/icon triggers that stay unobtrusive during study.
3. **Unobservable PDF import & narrow file-format support**: Uploading a PDF gives no stage-by-stage progress feedback and appears unresponsive without an external embedding key, while real study materials span `.docx`, `.pptx`, `.xlsx`, `.md`, `.epub`, mindmaps (`.xmind`, `.mm`, `.opml`), screenshots/scans (`.png`, `.jpg`), embedded textbook diagrams, and linked local study directories (`D:\Study` / Obsidian).
4. **No stylus support**: Tablet and pen-enabled laptop users cannot annotate reading passages by hand or write math/pointer derivations on a per-question scratchpad with step-level error diagnosis.
5. **Missing direct study artifacts & anchored reading follow-ups**: Learners need inline selection micro-threads (`Little Tutor` + TTS read-aloud), structured chapter summaries, on-demand quizzes, and portable Anki `.apkg` flashcard decks derived from both summaries and weak/uncertain (`B?`) attempts.
6. **Static explanations lacking interactive simulations & execution-trace diagrams**: Modern AI study workflows require manipulable inline diagrams (draggable sliders, `GeoGebra` constructions, interactive HTML widgets) and deterministic code-to-diagram visualizers for linked lists, AVL/B+ trees, stacks, and graphs.
7. **No pluggable exam specialization (`11408` & `Guokao`), `SKILL.md` calibration, or proactive tutoring**: While the core workbench must remain subject-agnostic, the learner needs specialized `11408` and `Guokao` (`D:\Study\ExamQuestionBank`) workflows, `SKILL.md` prompt routing, auditable personalization memory, and ledger-grounded proactive nudges (inspired by Muse / Dot / DeepTutor).

## Solution

VeraFolio `v0.2.0` delivers the complete upgrade across seven integrated deep-module pillars while preserving every `v0.1.0` deterministic mastery and privacy invariant:

1. **Standalone `LocalVault` Across Web, Windows & Android (`ADR-0005`)**: Embeds SQLite (`@tauri-apps/plugin-sql` on Windows/Android; OPFS-backed `wa-sqlite` on Web) + local blob storage + shared pure TypeScript `LearningLedger` + local lexical/vector search + direct BYOK API calls so every client runs 100% standalone with zero server URL required, while FastAPI + PostgreSQL + Docker acts as an optional sync and heavy-compute hub.
2. **Conflict-Free Multi-Device Sync (`SyncEnvelope` + Dual `SyncEndpoint`)**: Append-only HLC-ordered **SyncEnvelope** event streams + `SHA-256` content-addressed file blobs synchronize cleanly over either **(a) Self-hosted FastAPI Sync Hub** or **(b) Serverless WebDAV / S3-compatible storage** (Jianguoyun WebDAV, Nextcloud, Alist, Cloudflare R2), alongside verified `.verafolio.zip` workspace archives (stripping credentials).
3. **Collapsible Corner Profile/Settings Hub, `ReadinessMatrix` & Dual-Axis i18n (`ADR-0004`)**: `32px` avatar/icon triggers in the bottom-left sidebar footer and top-right top bar open a unified drawer for Profile, Settings, **ReadinessMatrix**, reusable Provider keys, Main Model vs. fast Task Model, selectable `VectorStorePort` (`LocalSqliteVec`, `pgvector`, `Qdrant`) & `EmbedderPort` (zero-config local fallback + external Embedding API), probe-before-save validation, Sync, Skills/Memory, About, and independent UI Language (`zh-CN` / `en-US`) vs. Model Output Language.
4. **Observable Multimodal Ingestion, `WorkspaceManifest`, `VisualPractice` & Linked Folders**: Real-time stage tracker (`读取 -> 解析 -> 提取插图 -> 切块 -> 向量化 -> 就绪`) across `.pdf`, `.docx`, `.pptx`, `.xlsx`, `.md`, `.epub`, `.xmind`/`.mm`/`.opml`, and `.png`/`.jpg`/scanned pages (local OCR + **OutboundConsent**-gated Vision preview), `SHA-256` embedded figure harvesting, **VisualPractice** figure questions, authoritative **WorkspaceManifest** prompt injection, versioned index fingerprints (`needs_reindex`), single-failed-file removal, and Windows local-folder hash-diff sync.
5. **Stylus Ink (`InkLayer` + `Scratchpad`), `MicroTutorThread` & Study Outputs**: Native `PointerEvents` pen pressure and `touch-action: none` palm rejection for passage **InkLayer** markup and per-question **Scratchpad** derivations (persisted in **LocalVault**, synced via **SyncEnvelope**, with **OutboundConsent**-gated handwritten step diagnosis); inline selection **MicroTutorThread** + TTS read-aloud; outline-first **StudySummary** with source-drift alerts, **GeneratedQuiz** (`rule_verified` vs. `unverified`), and dual-track Anki `.apkg` / TSV **FlashcardDeck** export.
6. **Declarative `InteractiveWidget` & Sandbox `ExecutionTraceDiagram` (`ADR-0006`)**: Five-tier validated visualizers (`SVG`, `Mermaid`/`Mindmap`, strict-JSON `Chart.js`, `GeoGebra`, and null-origin sandboxed `Interactive HTML` with mandatory learner controls, `reset`, and `postMessage` follow-up prompts) plus deterministic C/C++/Python **ExecutionTraceDiagram** pointer steppers with stylus prediction overlays.
7. **Pluggable `DomainPack` (`11408` & `Guokao`), `SKILL.md` Routing, `LearnerMemory` & `ProactiveBrief` (`ADR-0007`)**: Declarative `agentskills.io`-compatible `SKILL.md` **DomainPack** mounts for **11408** (Math I, English I, 408, Politics) and **Guokao** (`XC` + `SL`, including importers for `D:\Study\ExamQuestionBank` `Obsidian-v2` and `DeepTutor-v2` that honor `待核` and `疑点` boundaries), three-layer inspectable/editable **LearnerMemory** (`L1 -> L2 -> L3`), and ledger-gated **ProactiveBrief** nudges.

## User Stories

1. As an Android or Windows student without a running server, I want to launch VeraFolio immediately into local **LocalVault** storage, create a **Space**, import materials, practice questions, and track **MasteryState** offline or with direct BYOK model keys.
2. As a multi-device student without a public server, I want to configure a WebDAV (such as Jianguoyun) or S3/R2 **SyncEndpoint** (or a LAN FastAPI Hub) on my phone and PC so spaces, documents, **Attempt** records, and ink strokes merge offline edits without conflicts.
3. As a student migrating or backing up data, I want to export and import a verified `.verafolio.zip` archive that preserves workspaces while excluding plaintext API keys and sync secrets. I also want to restore older backups.
4. As a student during focused study, I want minimal avatar/icon triggers in the bottom-left and top-right corners that expand on click into Profile, Settings, Middleware, Sync, Memory, and About panels.
5. As a student configuring AI and RAG middleware, I want a **ReadinessMatrix**, probe-before-save endpoint checks, reusable Provider credentials, separate Main and Task models, selectable Vector DB (`LocalSqliteVec`, `pgvector`, `Qdrant`) and Embedder (with zero-config local fallback), and independent UI (`zh-CN` / `en-US`) vs. Model Output language controls.
6. As a student importing a PDF or Office document, I want to watch a live stage progress bar showing unit, figure, and vector counts, remove or retry a single failed file without resetting the **Space**, and jump directly into reading or quiz mode when ready.
7. As a student organizing varied course files, I want to import `.pdf`, `.docx`, `.pptx`, `.xlsx`, `.md`, `.epub`, and mindmaps (`.xmind`, `.mm`, `.opml`) with exact `Page / Slide / Sheet / Node` **Citation** locators and extracted textbook figures.
8. As a student photographing lecture notes or scanned exam pages, I want `.png`/`.jpg` and scan pages extracted via local OCR or **OutboundConsent**-previewed Vision API and presented for quick text/LaTeX confirmation before indexing.
9. As a student practicing textbook diagrams and data tables, I want **VisualPractice** questions tied to verified source figures whose pixels and cited captions are validated without leaking visible answers.
10. As a Windows student with local folders (such as `D:\Study` or an Obsidian vault), I want to link a directory to a **Space** for incremental content-hash synchronization.
11. As a student asking about uploaded file counts or switching embedding models, I want the tutor grounded in the authoritative **WorkspaceManifest** and the index flagged `needs_reindex` with non-destructive versioned rebuilding.
12. As a tablet student reading passages, I want to write and highlight directly on **SourceDocument** units (**InkLayer**) with stylus pressure and palm rejection, synced across my devices.
13. As a student solving derivations, I want an expandable in-flow **Scratchpad** beside each **Question** where I can write by hand and optionally click *"诊断手写步骤"* (with **OutboundConsent** preview) for step-level critique without mutating **MasteryState**.
14. As a student reading dense explanations or English passages, I want to select a phrase or formula to open an anchored **MicroTutorThread** (`Little Tutor`) or trigger TTS read-aloud without cluttering the main study thread.
15. As a student consolidating a chapter, I want an outline-first **StudySummary** (separating definitions, conventions, formulas, and pitfalls with source-drift alerts), an on-demand **GeneratedQuiz** (`rule_verified` vs. `unverified`), and a dual-track **FlashcardDeck** exported as standard Anki `.apkg` and TSV files.
16. As a student learning math, physics, or CS concepts, I want inline **InteractiveWidget** explanations (`SVG`, `Mermaid`, `Chart.js`, `GeoGebra`, and null-origin sandboxed `Interactive HTML` with sliders, reset controls, and click-to-ask `postMessage` prompts).
17. As a student studying data structures and algorithms, I want to paste or select C/C++/Python linked-list, tree (AVL, B+ tree), stack, or graph code to step forward and backward through a deterministic **ExecutionTraceDiagram** and sketch predicted pointer targets with my stylus before stepping.
18. As a postgraduate **11408** candidate, I want to mount the **11408 DomainPack** on a **Space** to unlock four-course coverage heatmaps, textbook convention presets, Math I derivation rubrics, English I reading/sense drills, Politics source-to-claim checks, and `SKILL.md`-calibrated responses while my other spaces remain general-purpose.
19. As a **National Civil Service (`Guokao`)** candidate, I want to mount the **Guokao DomainPack** and import structured sets from `D:\Study\ExamQuestionBank` (`Obsidian-v2` / `DeepTutor-v2`, honoring `待核` and `疑点` flags) for timed `XC` module drills and split-pane `SL` material markup + point-by-point rubric critique.
20. As a returning learner, I want an inspectable, editable three-layer **LearnerMemory** (`L1/L2/L3` `LearnerProfile.md`) and an opt-in **ProactiveBrief** mode that offers concise 3-minute opening briefs, stall nudges, and cross-topic synthesis prompts backed by real ledger evidence.

## Implementation Decisions

1. **Cross-Language `LearningLedger` & `LocalVault` Contract**:
   - Keep `LearningLedger` pure and deterministic in both Python and TypeScript, verified against one shared golden JSON test corpus.
   - Abstract client persistence behind `LocalVaultPort` (SQLite tables for spaces, documents, units, figures, questions, attempts, disputes, conventions, ink strokes, summaries, flashcards, memory, and `sync_envelopes`, plus content-addressed blob storage by `SHA-256`).
2. **HLC `SyncEnvelope` & Pluggable `SyncTransportPort`**:
   - Every state mutation appends an immutable **SyncEnvelope** (`event_id`, `space_id`, `hlc`, `device_id`, `entity_kind`, `entity_id`, `op`, `payload`, `blob_hashes`).
   - Replaying the HLC-ordered union of envelopes across devices yields identical **MasteryState**, **ExcludedPage** sets, and **InkLayer** stroke lists.
   - Provide `FastApiSyncAdapter` (HTTP delta batch + missing-blob upload/download) and `WebDavS3SyncAdapter` (append-only per-device segment files + `blobs/<sha256>` objects + periodic checkpoint manifest, requiring zero server code on WebDAV/S3).
3. **Middleware Ports, `ReadinessMatrix` & `WorkspaceManifest`**:
   - Implement `VectorStorePort` (`LocalSqliteVecAdapter`, `PgVectorAdapter`, `QdrantHttpAdapter`) and `EmbedderPort` (`LexicalHashEmbedder` zero-config deterministic fallback + `OpenAICompatibleEmbedder`).
   - Store `(provider, model, dimension, endpoint)` on each active index version; mismatches set `needs_reindex` without deleting readable units or the prior index until rebuild finishes.
   - Inject `WorkspaceManifest` facts directly into tutor system prompts and support pure-function `Recall@k / MRR` evaluation.
4. **Multimodal Parsers, Figures & Ink**:
   - Parse `.pdf`, `.docx`, `.pptx`, `.xlsx`, `.md`, `.epub`, and `.xmind`/`.mm`/`.opml` both in standalone client mode (lightweight JS/TS parsers) and on FastAPI (Python parsers), normalizing to `(unit_index, unit_label, parse_status, raw_text, figures)`.
   - Store **InkLayer** and **Scratchpad** strokes as compact JSON stroke vectors (`points`, `pressure`, `tool`, `color`, `width`) committed locally under `50ms`, rasterizing PNG snapshots only upon explicit **OutboundConsent**-confirmed step diagnosis.
5. **Visualizers, Code Traces, `DomainPack` & `LearnerMemory`**:
   - Enforce strict pre-render validators for all five **InteractiveWidget** types and render `Interactive HTML` inside `<iframe sandbox="allow-scripts">` (`srcdoc`, null origin, CSP `connect-src 'none'`).
   - Run C/C++/Python trace instrumentation inside `VerificationSandbox` (`--network=none`, CPU/memory/step-count capped) to emit normalized `{step, line, stack, heap_nodes, pointers}` JSON frames; provide bundled deterministic trace fixtures and pure client Python-subset/JS trace support when offline.
   - Load **DomainPack** bundles (`pack.json` + standard `SKILL.md` playbooks + taxonomy/rubric templates + `ExamQuestionBank` parser handling `Obsidian-v2` YAML/`<details>`/`[[wikilinks]]` and `DeepTutor-v2` self-contained `.md`, mapping `NO_ANSWER` and `待核` items to `unverified`).
   - Store **LearnerMemory** as `L1` append-only event traces, `L2` evidence-cited surface summaries, and user-editable `L3` `LearnerProfile.md`, gating **ProactiveBrief** deterministically.

## Testing Decisions

- **Good tests verify observable external behavior at the five pre-agreed seams**, never private helpers or mock-only wiring.
- **Seam 1 (`LearningLedger` & `SyncEngine` in Python + TypeScript)**: Cross-language golden fixture parity, two-device offline divergence & HLC merge convergence, mistake-card selection, and `ProactiveBrief` trigger rules.
- **Seam 2 (`KnowledgeVault` & `LocalVault`)**: Multi-format parsers (`.pdf/.docx/.pptx/.xlsx/.md/.epub/.xmind/.mm/.opml` + images), `SHA-256` figure extraction, **VisualPractice** cue/pixel validation, single-failed-file removal, linked-folder hash-diff sync, `VectorStorePort` parity & `needs_reindex` fingerprinting, **WorkspaceManifest** accuracy, `DomainPack` + `ExamQuestionBank` (`待核` safety) loading, and `Space` cascade deletion (`T08`).
- **Seam 3 (`VerificationSandbox`)**: `VariantQuestion` & `GeneratedQuiz` `rule_verified` grading and bounded C/C++/Python **ExecutionTraceDiagram** snapshot extraction (timeout, memory limit, pointer cycle handling).
- **Seam 4 (`TutorWorkflow` & `SyncHub`)**: Middleware probe-before-save & **ReadinessMatrix**, FastAPI + mock WebDAV/S3 delta sync & `.verafolio.zip` credential-stripping round-trip, **OutboundConsent** gates (LLM, Vision OCR, **Scratchpad** diagnosis), **StudySummary** drift detection, binary `.apkg` SQLite/ZIP validity, `SKILL.md` routing, and `T01` to `T08` golden eval.
- **Seam 5 (`WorkbenchUI` Playwright at `1440x900` & `360x800`)**: Zero-server standalone study loop, two-context sync convergence, corner Settings/Readiness drawer, dual-axis i18n (`zh-CN`/`en-US`), upload stage progress bar, synthetic `PointerEvent` (`pointerType: 'pen'`) on **InkLayer** & **Scratchpad**, **MicroTutorThread**, **InteractiveWidget** & **ExecutionTraceDiagram** steppers, **11408** / **Guokao** pack activation, and dismissible **ProactiveBrief**.

## Workbench, review, model reliability, sources and project migration (issues 18 to 22)

After #17, implement these five independent slices in separate worktrees. All five block release #15. The linked acceptance criteria form part of this spec.

- [18. Reading and tutoring](issues/18-reading-and-tutoring.md) adapts the workbench to each pane and gives learners control of conversations, reading, memory evidence and proposed revisions.
- [19. Mistake review and planning](issues/19-mistake-review-and-planning.md) keeps a persistent mistake book, schedules spaced reviews and exports reviews and tasks to calendars.
- [20. Model reliability and usage](issues/20-model-reliability-and-usage.md) handles provider failures, incomplete responses, tool validation, context budgets and private usage accounting.
- [21. Retrieval, sources and diagnostics](issues/21-retrieval-sources-and-diagnostics.md) adds textbook retrieval, cited media study, linked sources, research discovery and a command line.
- [22. VeraFolio project migration](issues/22-verafolio-project-migration.md) supersedes the #16 namespace freeze and #07 export name. Use VeraFolio throughout the repository, `verafolio` for code and commands, `VERAFOLIO_*` for configuration and `.verafolio.zip` for new backups. Preserve Android upgrades, local data, existing archives and sync history. Account for each remaining legacy identifier.

Use `D:/Projects/DeepTutor` only as a read-only reference for architecture and interactions. Adapt the relevant behavior to VeraFolio's existing modules. Keep a single workbench and the subject-independent core. Preserve zero-server **LocalVault** operation on Web, Windows and Android, HLC-ordered **SyncEnvelope** convergence and deterministic **LearningLedger** replay. Enforce **Space** isolation, **ExcludedPage** filters, verifiable **Citation** links and **OutboundConsent** for each external destination. Study data and credentials stay out of logs and screenshots.

Apply Ponytail in full mode and `academic-humanizer` for prose. Use red-green TDD at the five existing seams only. Verify the running bilingual workbench with synthetic data at 1440x900 and 360x800. Capture and inspect actual screenshots, fix defects and recapture affected views. Keep controls accessible with a keyboard and touch, preserve in-flow study actions and respect the mobile safe area. Record tests and visual evidence for each ticket.

## Release acceptance

[Issue 15](issues/15-three-platform-packaging-and-v0.2-release.md) covers the final builds, upgrade checks, documentation and publication. Use the [DeepTutor README](https://github.com/HKUDS/DeepTutor#readme) and [Google NotebookLM](https://notebook.google/) as references for explaining the product. Write an original bilingual guide that starts with a learner's question and follows one chapter through practice and review. Use actual VeraFolio screenshots and distinguish offline study from optional network services.

After verification and review, publish the tested revision on `main` as the latest GitHub release, `v0.2.0`. Link the verified downloads and checksums from the README. This replaces the pre-release version comparison in #22. Remove old client links and version references from the repository homepage in both languages. Preserve historical releases, tags and assets, the separate 11408 bank release and the [migration guide](../../docs/migration.md).

## Out of Scope

- Multi-channel IM chatbot integrations (WeChat/Telegram/Slack bots), parental/guardian account hierarchies, and long-form video streaming players.
- DeepTutor's 18-platform IM and Partner group chat, RBAC and parental controls, OAuth and SSH tunnels, Classic/Modern dual shells, Electron with bundled Python, and Manim. Imported media in #21 serves timed transcript study.
- Silent automatic grading of subjective essays (`SL` Shenlun or Politics subjective items provide structured point-by-point rubric critiques and self-confirmed rubric checklists rather than silently minting objective **MasteryEvidence**).
