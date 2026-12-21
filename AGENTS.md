# OpenMind

Adaptive exam-sprint learning workbench (Web + Windows + Android) grounded in personal study materials and deterministic mastery replay.

## Stack & Toolchains

- **Backend**: Python `3.12` managed via `uv` (`FastAPI`, `Pydantic v2`, `LangGraph`, `SQLAlchemy 2.0 async`, `psycopg3`, `PyMuPDF`, `jieba`).
- **Frontend & Multi-platform**: `pnpm`, `React 19`, `TypeScript`, `Vite`, `TanStack Router/Query`, `Tailwind CSS`, `shadcn/ui`, packaged for Windows & Android via `Tauri v2`.
- **Database**: `PostgreSQL 17` with `pgvector` (`1024`-dim embeddings + `tsvector` RRF hybrid search + LangGraph Postgres checkpointer).
- **Verification**: Isolated `--network=none` Docker container runner (`SymPy` / Python) for deterministic `VariantQuestion` verification.

## Architecture: Deep Modules & Pre-agreed Test Seams

Build **deep modules** (small interface, rich hidden implementation) and test **only** across these five pre-agreed seams—never against private helpers or pass-through layers:

1. **`LearningLedger`** (*Seam 1 — Pure in-process domain interface*): parses `BatchAnswerSheet` input, grades objective items idempotently, folds `Attempt` / `Dispute` / `ActiveConvention` records to derive `MasteryState`, and plans `RemediationQueue` & `SprintOverlay`. Zero I/O.
2. **`KnowledgeVault`** (*Seam 2 — Module interface against test Postgres + deterministic fake embedder*): extracts PDF pages (flagging scan/empty-text pages), enforces `Space` isolation & cascade deletion (`T08`) and `ExcludedPage` hard filters (`T01`), runs RRF hybrid retrieval with page citations, and stores `ConventionConflict` items.
3. **`VerificationSandbox`** (*Seam 3 — Sandbox port interface*): verifies candidate `VariantQuestion` answers & traces via two adapters (`DockerSandboxAdapter` in production, restricted local/fake adapter in fast tests) to assign `VerificationStatus`.
4. **`TutorWorkflow`** (*Seam 4 — FastAPI HTTP + SSE endpoints*): LangGraph session orchestration (`StudyMode` routing, quiz `interrupt`/resume, `TwoStepHint`, `OutboundConsent` gate) verified end-to-end across `T01–T08` and the golden evaluation suite.
5. **`WorkbenchUI`** (*Seam 5 — Playwright E2E at `1440px` desktop 3-pane & `360px` mobile single-column*): responsive layout, IndexedDB `DraftSubmission` recovery (`T06`), inline `Citation` viewer, and interactive circular-queue diagram, keeping all action controls in normal document flow (never floating over content).

## Coding Discipline: Ponytail (Full Mode)

Write all code under **Ponytail (`full`)** rules alongside deep-module boundaries:
- **Smallest complete change**: solve the whole requirement with the least new code; zero single-implementation interfaces, pass-through wrappers, unused config, or speculative `"for later"` hooks.
- **Reuse platform & stdlib first**: add no dependency for work a few clear standard lines handle.
- **Comments**: one-line *why* only when code cannot show it; tag any deliberate deferral with `shortcut: <the limit>, <when to upgrade>` so `/ponytail-debt` can harvest it.
- **Checks & guardrails**: every non-trivial branch, parser, or state transition ships with a focused test at its pre-agreed seam; never cut boundary validation, data-loss prevention, security, or accessibility (`360px` readability, text+badge status, keyboard operation).

## Context Pointers

- Product requirements, acceptance script (`T01–T08`), and quality baselines: read `docs/product-requirements.md` when scoping specs, tickets, or acceptance assertions.
- Coding standards & architecture trade-offs: read `GLOSSARY.md` before naming identifiers or tests, and check `docs/adr/` before changing cross-platform, RAG, or mastery-state architecture.

## Agent skills

### Issue tracker

Issues and specs are tracked as local markdown files under `.scratch/<feature-slug>/`. See `docs/agents/issue-tracker.md`.

### Triage labels

Default five-role triage label vocabulary (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context domain model (`GLOSSARY.md` and `docs/adr/` at the repo root). See `docs/agents/domain.md`.
