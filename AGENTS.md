# VeraFolio · 知隅

Subject-agnostic adaptive learning workbench (Web, Windows, and Android) grounded in personal study materials, standalone local-first storage, conflict-free cross-device sync, and deterministic mastery replay. Exam specializations (such as 11408 and National Civil Service) mount strictly as pluggable **DomainPack** bundles without altering the subject-agnostic core.

## Stack & Toolchains

- **Backend (Optional Sync & Heavy-Compute Hub)**: Python `3.12` managed via `uv` (`FastAPI`, `Pydantic v2`, `LangGraph`, `SQLAlchemy 2.0 async`, `psycopg3`, `PyMuPDF`, `python-docx`, `python-pptx`, `openpyxl`, `jieba`).
- **Frontend & Standalone Multi-platform**: `pnpm`, `React 19`, `TypeScript`, `Vite`, `Tailwind CSS v4`, packaged for Windows and Android via `Tauri v2` (`@tauri-apps/plugin-sql` native SQLite + Tauri FS on Windows/Android; OPFS/IndexedDB `wa-sqlite` on Web).
- **Storage & Vector Ports**: Authoritative relational storage (`LocalVault` SQLite on standalone clients; `PostgreSQL 17` in hub deployments) paired with selectable `VectorStorePort` (`LocalSqliteVec`, `pgvector`, `Qdrant` HTTP) and `EmbedderPort` (zero-config local lexical-vector fallback + OpenAI-compatible Embedding APIs).
- **Sync**: HLC-ordered append-only **SyncEnvelope** event log + `SHA-256` content-addressed blobs over `FastApiSyncAdapter`, serverless `WebDavS3SyncAdapter` (Jianguoyun WebDAV / Nextcloud / Cloudflare R2), and `.verafolio.zip` archives.
- **Verification & Code Traces**: Isolated `--network=none` Docker container runner (`SymPy` / Python / C / C++) for deterministic `VariantQuestion` verification and **ExecutionTraceDiagram** state snapshots.

## Architecture: Deep Modules & Pre-agreed Test Seams

Build **deep modules** (small interface, substantial hidden implementation). Write tests **only** across these five pre-agreed seams, never against private helpers or pass-through layers:

1. **`LearningLedger` & `SyncEngine`** (*Seam 1: pure in-process domain interface in both Python and TypeScript*): parses `BatchAnswerSheet` input, grades objective items idempotently, folds `Attempt`, `Dispute`, and `ActiveConvention` records to derive `MasteryState`, plans `RemediationQueue` and `SprintOverlay`, selects mistake-driven `FlashcardDeck` candidates, evaluates `ProactiveBrief` triggers, and merges HLC `SyncEnvelope` streams deterministically. Guarded by a shared cross-language golden JSON fixture suite. Zero I/O.
2. **`KnowledgeVault` & `LocalVault`** (*Seam 2: storage & retrieval module interface*): ingests `.pdf`, `.docx`, `.pptx`, `.xlsx`, `.md`, `.epub`, `.xmind`/`.mm`/`.opml`, and images (`VisualExtractorPort`), extracts `SHA-256` embedded figures, enforces `Space` isolation with cascade purge (`T08`) and `ExcludedPage`/unit hard filters (`T01`), manages `VectorStorePort`/`EmbedderPort` versioned fingerprints and `WorkspaceManifest`, syncs linked local folders, loads `DomainPack` manifests (`SKILL.md` + `ExamQuestionBank` adapters), and persists `InkLayer`/`Scratchpad` strokes and three-layer `LearnerMemory` (`L1/L2/L3`).
3. **`VerificationSandbox`** (*Seam 3: sandbox port interface*): verifies candidate `VariantQuestion` and `GeneratedQuiz` answer keys (`DockerSandboxAdapter` in production, restricted local/fake adapter in fast tests) and extracts bounded step-by-step heap/stack snapshots for **ExecutionTraceDiagram**.
4. **`TutorWorkflow` & `SyncHub`** (*Seam 4: FastAPI HTTP and SSE endpoints + WebDAV/S3 sync contract*): orchestrates LangGraph sessions, `SKILL.md` prompt routing, `MicroTutorThread` anchored follow-ups, `OutboundConsent` gates (LLM, Vision OCR, `Scratchpad` step diagnosis), `StudySummary` / `GeneratedQuiz` / `.apkg` `FlashcardDeck` generation, middleware probe-before-save & `ReadinessMatrix`, delta `SyncEnvelope` push/pull + blob dedup, and `T01` to `T08` golden evaluation.
5. **`WorkbenchUI`** (*Seam 5: Playwright E2E at `1440x900` desktop 3-pane and `360x800` mobile single-column*): verifies 100% standalone zero-server study loop, cross-context sync convergence, bottom-left & top-right collapsible Settings/Readiness drawer, independent UI vs. output language (`zh-CN`/`en-US`), live upload stage progress, `PointerEvents` stylus `InkLayer` & `Scratchpad`, `InteractiveWidget` & `ExecutionTraceDiagram` steppers, `DomainPack` views, and dismissible `ProactiveBrief` cards. All action controls remain in normal document flow and never float over content.

## Coding Discipline: Ponytail (Full Mode)

Write all code under **Ponytail (`full`)** rules alongside deep-module boundaries:

- **Smallest complete change**: solve the full requirement with minimal new code. Omit single-implementation interfaces, pass-through wrappers, unused config, and speculative `"for later"` hooks.
- **Reuse platform & stdlib first**: do not add a dependency for work a few clear standard lines handle (for example, stdlib `zipfile`/`sqlite3`/`xml.etree` for `.epub`, `.xmind`, `.mm`, `.opml`, and Anki `.apkg` packaging).
- **Comments**: write one-line *why* comments only when code cannot show intent. Tag every deliberate deferral with `shortcut: <the limit>, <when to upgrade>` so `/ponytail-debt` can harvest it.
- **Checks & guardrails**: pair every non-trivial branch, parser, or state transition with a focused test at its pre-agreed seam. Never cut boundary validation, data-loss prevention, security, or accessibility (`360px` readability, text-paired status badges, keyboard operation).
- **Prose hygiene**: keep all repository Markdown docs, UI copy, and lecture templates free of em-dashes and AI hype filler words (`delve`, `underscore`, `pivotal`, `showcase`, `tapestry`, `testament`, `groundbreaking`, `vibrant`).

## Context Pointers

- Product requirements, acceptance script (`T01` to `T08`), and quality baselines: read `docs/product-requirements.md` and `.scratch/v0.2-full-platform-upgrade/spec.md`.
- Domain vocabulary and architecture trade-offs: read `GLOSSARY.md` before naming identifiers or tests, and check `docs/adr/` (`0001` through `0007`) before changing cross-platform, sync, RAG, visual, or mastery-state architecture.

## Agent skills

### Issue tracker

Issues and specs are tracked as local markdown files under `.scratch/<feature-slug>/`. See `docs/agents/issue-tracker.md`.

### Triage labels

Default five-role triage label vocabulary (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context domain model (`GLOSSARY.md` and `docs/adr/` at the repo root). See `docs/agents/domain.md`.
