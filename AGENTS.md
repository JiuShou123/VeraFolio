# OpenMind

Subject-agnostic adaptive learning workbench (Web, Windows, and Android) grounded in personal study materials and deterministic mastery replay. The 408 "Stack & Queue" module serves only as the seeded demonstration fixture and golden acceptance benchmark.

## Stack & Toolchains

- **Backend**: Python `3.12` managed via `uv` (`FastAPI`, `Pydantic v2`, `LangGraph`, `SQLAlchemy 2.0 async`, `psycopg3`, `PyMuPDF`, `jieba`).
- **Frontend & Multi-platform**: `pnpm`, `React 19`, `TypeScript`, `Vite`, `TanStack Router/Query`, `Tailwind CSS`, `shadcn/ui`, packaged for Windows and Android via `Tauri v2`.
- **Database**: `PostgreSQL 17` with `pgvector` (`1024`-dim embeddings, `tsvector` RRF hybrid search, and LangGraph Postgres checkpointer).
- **Verification**: Isolated `--network=none` Docker container runner (`SymPy` / Python) for deterministic `VariantQuestion` verification.

## Architecture: Deep Modules & Pre-agreed Test Seams

Build **deep modules** (small interface, substantial hidden implementation). Write tests **only** across these five pre-agreed seams, never against private helpers or pass-through layers:

1. **`LearningLedger`** (*Seam 1: pure in-process domain interface*): parses `BatchAnswerSheet` input, grades objective items idempotently, folds `Attempt`, `Dispute`, and `ActiveConvention` records to derive `MasteryState`, and plans `RemediationQueue` and `SprintOverlay`. Zero I/O.
2. **`KnowledgeVault`** (*Seam 2: module interface against test Postgres and a deterministic fake embedder*): extracts PDF pages (flagging scan or empty-text pages), enforces `Space` isolation with cascade deletion (`T08`) and `ExcludedPage` hard filters (`T01`), runs RRF hybrid retrieval with page citations, and stores `ConventionConflict` records.
3. **`VerificationSandbox`** (*Seam 3: sandbox port interface*): verifies candidate `VariantQuestion` answers and traces through two adapters (`DockerSandboxAdapter` in production, restricted local or fake adapter in fast tests) to assign `VerificationStatus`.
4. **`TutorWorkflow`** (*Seam 4: FastAPI HTTP and SSE endpoints*): orchestrates LangGraph sessions (`StudyMode` routing, quiz `interrupt`/resume, `TwoStepHint`, `OutboundConsent` gate). Verified end-to-end across `T01–T08` and the golden evaluation suite.
5. **`WorkbenchUI`** (*Seam 5: Playwright E2E at `1440px` desktop 3-pane and `360px` mobile single-column*): verifies responsive layout, IndexedDB `DraftSubmission` recovery (`T06`), inline `Citation` display, and optional topic-declared diagrams. All action controls remain in normal document flow and never float over content.

## Coding Discipline: Ponytail (Full Mode)

Write all code under **Ponytail (`full`)** rules alongside deep-module boundaries:

- **Smallest complete change**: solve the full requirement with minimal new code. Omit single-implementation interfaces, pass-through wrappers, unused config, and speculative `"for later"` hooks.
- **Reuse platform & stdlib first**: do not add a dependency for work a few clear standard lines handle.
- **Comments**: write one-line *why* comments only when code cannot show intent. Tag every deliberate deferral with `shortcut: <the limit>, <when to upgrade>` so `/ponytail-debt` can harvest it.
- **Checks & guardrails**: pair every non-trivial branch, parser, or state transition with a focused test at its pre-agreed seam. Never cut boundary validation, data-loss prevention, security, or accessibility (`360px` readability, text-paired status badges, keyboard operation).

## Context Pointers

- Product requirements, acceptance script (`T01–T08`), and quality baselines: read `docs/product-requirements.md` when scoping specs, tickets, or acceptance assertions.
- Domain vocabulary and architecture trade-offs: read `GLOSSARY.md` before naming identifiers or tests, and check `docs/adr/` before changing cross-platform, RAG, or mastery-state architecture.

## Agent skills

### Issue tracker

Issues and specs are tracked as local markdown files under `.scratch/<feature-slug>/`. See `docs/agents/issue-tracker.md`.

### Triage labels

Default five-role triage label vocabulary (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context domain model (`GLOSSARY.md` and `docs/adr/` at the repo root). See `docs/agents/domain.md`.
