# VeraFolio P0: Adaptive Exam-Sprint Workbench

**Status:** ready-for-agent  
**Prototype Context Pointer:** Validated via throwaway prototype on branch `prototype/workbench-loop` (`prototype/workbench-loop.html`). Verdict: the pure event-replay `LearningLedger` reducer handles positional batch-sheet blanks (`A,,?,跳,D`), idempotent submissions, **ConventionConflict** suspension and replay, **Dispute** exclusion, and non-destructive 10-minute **SprintOverlay** switching. All controls remain inside normal document flow across both `1440px` three-pane and `360px` single-column viewports.

## Problem Statement

Students preparing with personal handouts, textbooks, and past questions carry the full organizational burden when using generic AI chat or static study tools. After finishing a chapter or problem set, they must manually diagnose missed questions, remember which right answers were lucky guesses, and restate syllabus boundaries every session so the assistant does not drift onto only the latest topic. They also lack a reliable way to find unseen transfer questions on the exact weak point, check whether AI answers contradict their textbook's conventions, or practice without floating chrome breaking concentration on desktop and mobile screens.

## Solution

VeraFolio is a private, single-user, self-hosted adaptive learning workbench for any subject. One shared client codebase targets Web, Windows desktop, and Android, backed by FastAPI, LangGraph, PostgreSQL (`pgvector` and full-text hybrid search), and an isolated Docker verification sandbox. Within isolated subject **Space** instances, a student starts either from the seeded 408 Data Structures ("Stack & Queue") sample or from uploaded chapter PDFs and pasted text. The student selects a **StudyMode**, submits answers through an inline **BatchAnswerSheet** (`A, B?, ?, 跳, D`), inspects grounded **Citation** passages and optional topic diagrams in place, and resolves any **ConventionConflict** or **Dispute** without losing raw history. Weak **Topic** items enter a **RemediationQueue** backed by **TwoStepHint** scaffolding and sandbox-verified unseen **VariantQuestion** retests, with an optional non-destructive 10-minute **SprintOverlay** and full recovery across refreshes or model outages.

## User Stories

1. As a student, I want to launch directly into a curated 408 "Stack & Queue" **Space** on first visit without configuring a full-semester schedule, so that I can test a complete study-to-remediation loop within two minutes.
2. As a student, I want to create separate **Space** workspaces for any subject (such as 408, Math I, English, or a technical textbook), so that materials, **Scope**, **DraftSubmission**, and **MasteryState** stay isolated across subjects.
3. As a student, I want my active **Scope** (subject, chapters, configurable sub-unit coverage, **StudyMode**, and optional time budget) continuously visible, so that the tutor never silently narrows my target to the most recent conversation topic.
4. As a student, I want to upload a text-based chapter PDF or paste raw study text into a **Space** and inspect file name, page count, and flagged scan/unparseable pages with a manual paste fallback, so that missing OCR text never silently drops syllabus content.
5. As a student, I want to edit the extracted chapter/**Topic** draft and mark specific **ExcludedPage** numbers on a **SourceDocument**, so that prefaces, appendices, or off-syllabus pages are never retrieved, cited, or turned into questions.
6. As a student, I want to delete an entire **SourceDocument** or **Space** and have its raw text, vector/lexical indexes, cached generations, and records permanently purged without affecting identically named files in another **Space**, so that I retain strict control over my data.
7. As a student, I want explicit **Space**-scoped **OutboundConsent** that previews the external model provider and exact **SourceDocument** passages before any external transmission (while still letting me practice verified questions offline when declined or revoked), so that private study notes are never sent out without consent.
8. As a student, I want to choose between *learn_then_test*, *direct_test*, and *practice_one_by_one* **StudyMode** options and switch at any time, so that I control whether explanations come before quizzes or vice versa.
9. As a student in *learn_then_test* mode, I want uninterrupted chapter cards where clicking *"how did this step come about?"* expands only that step (with an example or diagram) and returns directly to my spot afterward, so that asking one local question neither triggers premature quizzes nor repeats the whole chapter.
10. As a student studying 408 circular queues, I want to step forward, step backward, and reset an 8-slot (`0..7`) pointer wrap-around diagram showing `front`, `rear`, and the reserved empty slot without altering my **Attempt** or **MasteryState**, so that I can visually verify index modular arithmetic.
11. As a student taking a chapter quiz, I want to answer either by clicking per-question buttons or typing compact shorthand (`A, B?, ?, 跳, D`, `√`, `×`, full/half-width punctuation, or newline/comma-separated entries) into an inline **BatchAnswerSheet**, so that submitting multiple answers requires minimal typing.
12. As a student entering incomplete shorthand such as `A,,?,跳,D`, I want empty slots between delimiters preserved in their exact question positions without shifting subsequent answers forward, excess entries blocked in red and text, and blank slots confirmed explicitly in a preview card before grading, so that typos never misgrade my work.
13. As a student taking a unified chapter quiz, I want standard answers, explanations, and solution-revealing hints strictly withheld prior to confirmed submission (requiring explicit conversion to aided practice if I demand immediate help), so that unified assessment remains honest.
14. As a student double-clicking submit or retrying after a network drop, I want batch submission to be strictly idempotent per submission batch token, so that one quiz round never writes duplicate **Attempt** records.
15. As a student reviewing quiz feedback, I want to click *"back to textbook"* beneath any question to expand the supporting **SourceDocument** page and exact **Citation** passage inline and return focus to my card on close, so that I can verify explanations without downloading files or leaving the conversation flow.
16. As a student, I want self-skipped items (`跳`) kept as *unverified* rather than marked mastered, lucky guesses (`B?`) and hint-aided answers marked *needs_verification*, and wrong or unknown (`?`) answers marked *needs_remediation*, so that my **RemediationQueue** reflects evidence rather than self-assessment alone.
17. As a student practicing in the **RemediationQueue**, I want progressive **TwoStepHint** support (Step 1 reasoning direction, Step 2 intermediate state) and a *"view solution"* escape hatch that records aided completion and requires a fresh unseen **VariantQuestion** next time, so that I get unstuck without inflating independent mastery.
18. As a student completing remediation, I want retest **VariantQuestion** items to alter problem conditions or solving direction (never just shuffling option letters), prioritizing unseen verified pool items and falling back to LangGraph plus Docker sandbox-verified (`rule_verified`) generation (or displaying *"pending question"* when none exists), so that **MasteryEvidence** cannot be polluted by hallucinated AI keys or repeated identical questions.
19. As a student, I want a **Topic** promoted to *provisionally_mastered* only when my two most recent valid attempts are independent **MasteryEvidence** passes on two distinct verified questions (at least one being a **VariantQuestion**), with both evidence records expandable on demand, so that every recommendation reason is auditable.
20. As a student encountering conflicting textbook definitions in the same **Space** (such as `rear` pointing to the tail element vs. the next write slot), I want automatic scoring on affected **Topic** items suspended (`conflict_suspended`), both **Citation** passages displayed side by side, and only affected items recalculated via replay once I lock an **ActiveConvention**, so that convention differences never misjudge ability.
21. As a student who disagrees with a question's key, I want to flag a **Dispute** that immediately removes that **Attempt** from **MasteryState** replay while keeping my original raw submission separate from any later key correction, so that bad questions never trap me in false remediation loops.
22. As a student who suddenly has ten minutes left (or feels mentally fatigued), I want to activate a 10-minute **SprintOverlay** (or single-card low-burden view) that previews what fits the budget and what is deferred without overwriting my underlying **Scope** or auto-submitting my in-progress **DraftSubmission**, so that short study windows remain safe.
23. As a student whose browser refreshes, loses connectivity, or hits an external LLM failure mid-session, I want my **DraftSubmission**, option order, card position, and deterministic grading preserved locally (`<200ms` local UI response, explicit *"尚未保存"* retry indicator on storage error), so that outages never erase progress.
24. As a student switching between a desktop monitor, a Windows `.exe` app, and an Android `.apk` phone (`360px` viewport), I want all buttons inside normal document flow (never floating over words or formulas), horizontally scrollable wide math formulas, text-paired status badges, keyboard-operable quiz submission, and configurable backend `Server URL` connection to my self-hosted FastAPI instance, so that work continues across devices.

## Implementation Decisions

### 1. Subject-Agnostic Architecture Guard

408 "Stack & Queue" is strictly a seeded demonstration fixture and golden acceptance benchmark (`T01–T08`), never a schema or layout constraint:

- **Configurable Scope Sub-Units**: Each **Space** stores a generic list of sub-units/chapters (408 seeds four sub-courses as data; any other subject stores its own chapters or modules).
- **Optional Topic-Declared Diagrams**: Interactive visualizers (such as the 8-slot circular-queue stepper) mount only when a **Topic** or card declares that diagram type; all other subjects render generic **Citation**, formula, and ledger panels.

### 2. Five Deep Modules (No Shallow Pass-Through Layers)

1. **`LearningLedger` (Pure In-Process Domain Module)**
   - **Interface**: Pure, deterministic functions accepting plain domain records and returning parsed sheet previews, validated submission outcomes, replay-derived **MasteryState**, prioritized **RemediationQueue**, **SprintOverlay** selections, and **IndependentRetestPassRate** metrics. Zero database, network, or LLM dependencies.
   - **Core Replay Contract (distilled from `prototype/workbench-loop`, `<script id="learning-ledger-core">`)**:
     ```ts
     type VerificationStatus = "curated" | "user_confirmed" | "rule_verified" | "unverified";
     type ConfidenceFlag = "confident" | "uncertain" | "unknown" | "self_skipped" | "unanswered";
     type MasteryState =
       | "unverified"
       | "needs_remediation"
       | "needs_verification"
       | "verified_once"
       | "provisionally_mastered"
       | "conflict_suspended";
     ```
   - **Invariants**:
     - Delimiters (`,`, `，`, `\n`) preserve empty slots by index. Excess slots or malformed tokens block submission, and blank slots require an explicit confirmation flag.
     - Each submission carries a deterministic client batch token. Duplicate batch tokens return an idempotent no-op response (`T03`).
     - `unverified` questions, active **Dispute** attempts, and unresolved **ConventionConflict** topics never contribute **MasteryEvidence**. *provisionally_mastered* requires the last 2 valid attempts on a **Topic** to be independent confident first-try passes (`hintsUsed == 0`, `!solutionViewed`) on 2 distinct verified questions where at least 1 is a **VariantQuestion**.

2. **`KnowledgeVault` (PostgreSQL Hybrid RAG & Space Isolation Module)**
   - **Interface**: Ingests PDF or pasted text into a **Space** (returning page manifests and unparsed scan-page lists), updates **ExcludedPage** sets and **Scope** drafts, runs SQL-native Reciprocal Rank Fusion (RRF) over `pgvector` (`1024`-dim HNSW) and `jieba`-segmented PostgreSQL `tsvector('simple')` GIN indexes (`ADR-0002`), manages **ConventionConflict** and **ActiveConvention** records, and performs transactional cascade deletion of documents or entire **Space** workspaces (`T08`).
   - **Invariants**: Every retrieval query enforces mandatory `space_id = :space_id` and `NOT (page_no = ANY(:excluded_pages))` predicates in SQL prior to ranking (`T01`, `T08`). The embedder dependency is injected through a two-adapter port (`OpenAICompatibleEmbedder` and deterministic `HashFakeEmbedder` outputting `1024`-dim vectors).

3. **`VerificationSandbox` (Deterministic Variant Verification Module)**
   - **Interface**: Single `verify_variant(script, expected_answer, timeout_ms)` port deciding whether an AI-proposed **VariantQuestion** promotes from `unverified` to `rule_verified` (`ADR-0003`).
   - **Adapters**: `DockerSandboxAdapter` running an isolated `--network=none`, `--read-only`, CPU/memory-capped Python + `SymPy` container in production, and `LocalDeterministicSandboxAdapter` for fast offline seam tests.

4. **`TutorWorkflow` (LangGraph Stateful Session & FastAPI SSE Module)**
   - **Interface**: REST and Server-Sent Events (SSE) contract for session progression, step zoom-in (`R03`), unified quiz `interrupt`/resume, **TwoStepHint** delivery, two-tier **VariantQuestion** supply (verified pool first, then LangGraph + `VerificationSandbox`, then *"pending question"* fallback), and **OutboundConsent** enforcement (`7.2`).
   - **Invariants**: Persists graph checkpoints in PostgreSQL (`langgraph-checkpoint-postgres`). Blocks any external LLM call unless the target **Space** holds active **OutboundConsent** (returning the provider name and candidate **SourceDocument** snippets for confirmation first). During unified quizzes prior to batch confirmation, follow-up prompts never reveal keys or hints unless the student explicitly converts the item to aided practice (`5.3`, `T02`). Optional single-user `ACCESS_TOKEN` header guards self-hosted deployments.

5. **`WorkbenchUI` (React 19 + Vite SPA + Tauri v2 Client Module)**
   - **Interface**: One responsive SPA (`ADR-0001`) rendering three panes on wide viewports (`Scope & Policy` | `Study & Quiz Stream` | `Citation & Interactive Diagram`) and collapsing to one scroll column at `360px` without floating action bars over content.
   - **Invariants**: Writes every **DraftSubmission** edit to IndexedDB before background FastAPI sync (`<200ms` visible feedback; displays *"尚未保存"* with intact input on sync failure). Ships static assets to Web and to `Tauri v2` desktop (Windows `.exe`/`.msi`) and mobile (Android `.apk`) shells with a configurable `Server URL` connection screen.

### 3. Core Data Schema Concepts (PostgreSQL 17)

- `spaces` (`ON DELETE CASCADE` root): subject metadata, active **StudyMode**, generic **Scope** config, **ActiveConvention** map, **OutboundConsent** state.
- `source_documents` & `source_chunks`: tied to `space_id`, storing `page_no`, `parse_status` (`ok` | `scan_empty`), raw text, `jieba` `tsvector`, and `vector(1024)` embedding; `excluded_pages` array on `source_documents`.
- `topics` & `convention_conflicts`: per-space knowledge units, estimated minutes, importance tier, optional diagram type, and conflicting **Citation** pairs.
- `questions`: tied to `space_id` and primary `topic_id`, recording provenance (`curated` | `imported` | `ai_generated`), `verification_status`, variant parent relation, convention-keyed standard answers, **TwoStepHint** pair, verification script/audit trace, and **Citation** pointer.
- `quiz_drafts`, `submission_batches` (unique batch token per space), `attempts` (immutable append-only records), and `disputes` (separate audit rows toggled without mutating raw attempts).

## Testing Decisions

- **Philosophy**: Test observable behavior exclusively across pre-agreed public seams using independent literal expectations. Never mock internal collaborators, assert on private helpers or call counts, or write tautological assertions. Every coding slice follows `Ponytail (full)` and Red -> Green vertical `/tdd`.
- **Pre-agreed Seams**:
  1. **Seam 1 (`LearningLedger` pure domain interface)**: Zero-I/O unit suite verifying `BatchAnswerSheet` parsing (`T02`), batch idempotency (`T03`), hint vs. independent **MasteryEvidence** replay (`T04`), **ConventionConflict** suspension and **Dispute** rollback (`T05`, `R08`), **SprintOverlay** isolation (`T06`), and **IndependentRetestPassRate** calculation (`8.2`).
  2. **Seam 2 (`KnowledgeVault` against real test PostgreSQL `pgvector` and `HashFakeEmbedder`)**: Verifies PDF text/scan anomaly detection (`R02`), SQL-enforced **ExcludedPage** zero-recall (`T01`), RRF hybrid retrieval ranking on mixed Chinese and `rear`/`mod` formulas, and cross-**Space** isolation with cascade purge (`T08`).
  3. **Seam 3 (`VerificationSandbox` port across both adapters)**: Verifies valid Python/`SymPy` scripts promote variants to `rule_verified`, while wrong keys, syntax errors, timeouts, or network attempts degrade to `unverified`.
  4. **Seam 4 (`TutorWorkflow` via FastAPI `httpx.AsyncClient` HTTP and SSE)**: End-to-end backend acceptance tests with `DeterministicFakeLLM` and real PostgreSQL covering `T01–T08`, **OutboundConsent** blocking, pre-submit zero-leakage guardrails, mid-stream LLM failure recovery (`T07`), and the **Golden Evaluation Suite** over the curated 408 fixture set.
  5. **Seam 5 (`WorkbenchUI` via Playwright at `1440px` and `360px` viewports)**: Verifies keyboard quiz entry, no-floating-occlusion readability, circular-queue step visualizer, IndexedDB refresh/sprint draft preservation (`T06`), and `<200ms` local selection feedback.

## Out of Scope

- Full four-subject commercial question banks, multi-year 408 past-exam heatmaps, and full knowledge-graph visualization (`P1`).
- Subject-specialized English word-sense flashcards, Math freehand derivation grading, and Politics material-argumentation rubrics (`P1`).
- Multi-tenant user registration, OAuth, billing, spaced-repetition scheduling algorithms, open agent marketplaces, arbitrary student-editable code execution IDEs, and exam score prediction (`P2`).

## Further Notes

- Development order follows `docs/product-requirements.md` §8.3: lock the deterministic offline sample loop first, layer real document hybrid RAG and sandbox-verified generation second, and gate multi-platform packaging on `T01–T08` and §7.2 quality checks.
