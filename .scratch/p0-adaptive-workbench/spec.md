# OpenMind P0: Adaptive Exam-Sprint Workbench

**Status:** ready-for-agent  
**Prototype Context Pointer:** Validated via throwaway prototype on branch `prototype/workbench-loop` (`prototype/workbench-loop.html`). Verdict: the pure event-replay `LearningLedger` reducer cleanly handles positional batch-sheet blanks (`A,,?,跳,D`), idempotent submissions, **ConventionConflict** suspension/replay, **Dispute** exclusion, and non-destructive 10-minute **SprintOverlay** switching, while keeping all controls inside normal document flow across both `1440px` three-pane and `360px` single-column viewports.

## Problem Statement

Postgraduate exam-sprint students studying with personal handouts, textbooks, and past questions currently bear all organizational memory themselves when using generic AI chat or static study tools: after finishing a chapter or problem set, they must manually diagnose why they missed a question, remember which right answers were merely lucky guesses, restate their syllabus boundaries every session so the AI does not drift onto only the latest topic, hunt for unseen transfer questions on the exact weak point, verify whether AI explanations or generated answers contradict their textbook's conventions, and avoid floating UI chrome or multi-page round-trips that break concentration on desktop and mobile screens.

## Solution

OpenMind delivers a private, single-user self-hosted adaptive learning workbench across Web, Windows desktop, and Android from one shared client codebase backed by FastAPI, LangGraph, PostgreSQL (`pgvector` + full-text hybrid search), and an isolated Docker verification sandbox. Within isolated subject **Space** instances, a student studies either the built-in 408 Data Structures ("Stack & Queue") sample or their own uploaded chapter PDF/text, picks their **StudyMode** pacing, submits answers rapidly via an inline **BatchAnswerSheet** (`A, B?, ?, 跳, D`), inspects grounded textbook **Citation** spans and interactive state diagrams in place, resolves any **ConventionConflict** or **Dispute** without losing raw history, practices weak **Topic** items using **TwoStepHint** scaffolding and sandbox-verified unseen **VariantQuestion** retests, optionally compresses work into a non-destructive 10-minute **SprintOverlay**, and resumes seamlessly after any refresh, interruption, or model outage.

## User Stories

1. As an exam-sprint student, I want to launch directly into a curated 408 "Stack & Queue" **Space** on first visit without configuring a full-semester schedule, so that I can experience a complete study-to-remediation loop within two minutes.
2. As an exam-sprint student, I want to create separate **Space** workspaces for different subjects (such as 408 and Math I), so that my materials, **Scope**, **DraftSubmission**, and **MasteryState** never mix across subjects.
3. As an exam-sprint student, I want my active **Scope** (subject, chapters, four-subcourse 408 coverage, **StudyMode**, and optional time budget) continuously visible, so that the tutor never silently narrows my study target to the most recent conversation topic.
4. As an exam-sprint student, I want to upload a text-based chapter PDF or paste raw study text into a **Space** and inspect file name, page count, and flagged scan/unparseable pages with a manual paste fallback, so that missing OCR text never silently drops syllabus content.
5. As an exam-sprint student, I want to edit the extracted chapter/**Topic** draft and mark specific **ExcludedPage** numbers on a **SourceDocument**, so that prefaces, appendices, or off-syllabus pages are never retrieved, cited, or turned into questions.
6. As an exam-sprint student, I want to delete an entire **SourceDocument** or **Space** and have its raw text, vector/lexical indexes, cached generations, and records permanently purged without affecting identically named files in another **Space**, so that I retain strict control over my data.
7. As an exam-sprint student, I want explicit **Space**-scoped **OutboundConsent** that previews the external model provider and exact **SourceDocument** passages before any external transmission—and still lets me practice verified questions offline when declined or revoked—so that my private study notes are never sent out without my knowledge.
8. As an exam-sprint student, I want to choose between *learn_then_test*, *direct_test*, and *practice_one_by_one* **StudyMode** options and switch at any time, so that I control whether explanations come before quizzes or vice versa.
9. As an exam-sprint student in *learn_then_test* mode, I want uninterrupted chapter cards where clicking *"how did this step come about?"* expands only that step (with an example or diagram) and returns directly to my spot afterward, so that asking one local question neither triggers premature quizzes nor repeats the whole chapter.
10. As an exam-sprint student studying 408 circular queues, I want to step forward, step backward, and reset an 8-slot (`0..7`) pointer wrap-around diagram showing `front`, `rear`, and the reserved empty slot without altering my **Attempt** or **MasteryState**, so that I can visually verify index modular arithmetic.
11. As an exam-sprint student taking a chapter quiz, I want to answer either by clicking per-question buttons or typing compact shorthand (`A, B?, ?, 跳, D`, `√`, `×`, full/half-width punctuation, or newline/comma-separated entries) into an inline **BatchAnswerSheet**, so that submitting multiple answers requires minimal typing.
12. As an exam-sprint student entering incomplete shorthand such as `A,,?,跳,D`, I want empty slots between delimiters preserved in their exact question positions without shifting subsequent answers forward, excess entries blocked in red+text, and blank slots confirmed explicitly in a preview card before grading, so that typos never misgrade my work.
13. As an exam-sprint student taking a unified chapter quiz, I want standard answers, explanations, and solution-revealing hints strictly withheld prior to confirmed submission (requiring explicit conversion to aided practice if I demand immediate help), so that unified assessment remains honest.
14. As an exam-sprint student double-clicking submit or retrying after a network drop, I want batch submission to be strictly idempotent per submission batch token, so that one quiz round never writes duplicate **Attempt** records.
15. As an exam-sprint student reviewing quiz feedback, I want to click *"back to textbook"* beneath any question to expand the supporting **SourceDocument** page and exact **Citation** passage inline and return focus to my card on close, so that I can verify every explanation without downloading files or leaving the conversation flow.
16. As an exam-sprint student, I want self-skipped items (`跳`) kept as *unverified* rather than marked mastered, lucky guesses (`B?`) and hint-aided answers marked *needs_verification*, and wrong or unknown (`?`) answers marked *needs_remediation*, so that my **RemediationQueue** reflects real evidence rather than wishful self-assessment.
17. As an exam-sprint student practicing in the **RemediationQueue**, I want progressive **TwoStepHint** support (Step 1 reasoning direction, Step 2 intermediate state) and a *"view solution"* escape hatch that records aided completion and requires a fresh unseen **VariantQuestion** next time, so that I get unstuck without faking independent mastery.
18. As an exam-sprint student completing remediation, I want retest **VariantQuestion** items to alter problem conditions or solving direction (never just shuffling option letters), prioritizing unseen verified pool items and falling back to LangGraph + Docker sandbox-verified (`rule_verified`) generation—or honestly displaying *"pending question"* when none exists—so that **MasteryEvidence** cannot be polluted by hallucinated AI keys or repeated identical questions.
19. As an exam-sprint student, I want a **Topic** promoted to *provisionally_mastered* only when my two most recent valid attempts are independent **MasteryEvidence** passes on two distinct verified questions (at least one being a **VariantQuestion**), with both evidence records expandable on demand, so that I understand and trust every recommendation reason.
20. As an exam-sprint student encountering conflicting textbook definitions in the same **Space** (such as `rear` pointing to the tail element vs. the next write slot), I want automatic scoring on affected **Topic** items suspended (`conflict_suspended`), both **Citation** passages displayed side by side, and only affected items recalculated via replay once I lock an **ActiveConvention**, so that textbook convention differences never misjudge my ability.
21. As an exam-sprint student who disagrees with a question's key, I want to flag a **Dispute** that immediately removes that **Attempt** from **MasteryState** replay while keeping my original raw submission separate from any later key correction, so that bad questions never trap me in false remediation loops.
22. As an exam-sprint student who suddenly only has ten minutes left (or feels mentally fatigued), I want to activate a 10-minute **SprintOverlay** (or single-card low-burden view) that previews what fits the budget and what is deferred without overwriting my underlying **Scope** or auto-submitting my in-progress **DraftSubmission**, so that I can use short fragments of time safely.
23. As an exam-sprint student whose browser refreshes, loses connectivity, or hits an external LLM failure mid-session, I want my **DraftSubmission**, option order, card position, and deterministic grading preserved locally (`<200ms` local UI response, explicit *"not yet saved"* retry indicator on storage error), so that outages never erase my progress.
24. As an exam-sprint student switching between a desktop monitor, a Windows `.exe` app, and an Android `.apk` phone (`360px` viewport), I want all buttons placed inside normal document flow (never floating over words or formulas), horizontally scrollable wide math formulas, text-paired status badges, keyboard-operable quiz submission, and configurable backend `Server URL` connection to my self-hosted FastAPI instance, so that I can continue seamlessly from any device.

## Implementation Decisions

### 1. Five Deep Modules (No Shallow Pass-Through Layers)

1. **`LearningLedger` (Pure In-Process Domain Module)**
   - **Interface**: Pure, deterministic functions accepting plain domain records and returning parsed sheet previews, validated submission outcomes, replay-derived **MasteryState**, prioritized **RemediationQueue**, **SprintOverlay** selections, and **IndependentRetestPassRate** metrics. Zero database, network, or LLM dependencies.
   - **Core Replay Contract (validated in `prototype/workbench-loop`)**:
     ```ts
     // Distilled from prototype/workbench-loop (<script id="learning-ledger-core">)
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
     - Delimiters (`,`, `，`, `\n`) preserve empty slots by index; excess slots or malformed tokens hard-block submission; blank slots require explicit confirmation flag.
     - Submission carries a deterministic client batch token; duplicate batch tokens return an idempotent no-op response (`T03`).
     - `unverified` questions, active **Dispute** attempts, and unresolved **ConventionConflict** topics never contribute **MasteryEvidence**; *provisionally_mastered* requires the last 2 valid attempts on a **Topic** to be independent confident first-try passes (`hintsUsed == 0`, `!solutionViewed`) on 2 distinct verified questions where at least 1 is a **VariantQuestion**.

2. **`KnowledgeVault` (PostgreSQL Hybrid RAG & Space Isolation Module)**
   - **Interface**: Ingests PDF/text into a **Space** (returning page manifests and unparsed scan-page lists), updates **ExcludedPage** sets and **Scope** drafts, executes SQL-native Reciprocal Rank Fusion (RRF) over `pgvector` (`1024`-dim HNSW) + `jieba`-segmented PostgreSQL `tsvector('simple')` GIN indexes (`ADR-0002`), manages **ConventionConflict** / **ActiveConvention** records, and performs transactional cascade deletion of documents or entire **Space** workspaces (`T08`).
   - **Invariants**: Every retrieval query enforces mandatory `space_id = :space_id` and `NOT (page_no = ANY(:excluded_pages))` predicates inside SQL prior to vector/BM25 ranking (`T01`, `T08`). Embedder dependency is injected through a two-adapter port (`OpenAICompatibleEmbedder` + deterministic `HashFakeEmbedder` outputting `1024`-dim vectors).

3. **`VerificationSandbox` (Deterministic Variant Verification Module)**
   - **Interface**: Single `verify_variant(script, expected_answer, timeout_ms)` port determining whether an AI-proposed **VariantQuestion** promotes from `unverified` to `rule_verified` (`ADR-0003`).
   - **Adapters**: `DockerSandboxAdapter` running an isolated `--network=none`, `--read-only`, CPU/memory-capped Python + `SymPy` container in production, and `LocalDeterministicSandboxAdapter` for fast offline seam tests.

4. **`TutorWorkflow` (LangGraph Stateful Session & FastAPI SSE Module)**
   - **Interface**: REST + Server-Sent Events (SSE) contract for session progression, step zoom-in (`R03`), unified quiz `interrupt` / resume, **TwoStepHint** delivery, two-tier **VariantQuestion** supply (verified pool first → LangGraph + `VerificationSandbox` second → honest *"pending question"* fallback), and **OutboundConsent** enforcement (`7.2`).
   - **Invariants**: Persists graph checkpoints in PostgreSQL (`langgraph-checkpoint-postgres`). Blocks any external LLM call unless the target **Space** holds active **OutboundConsent** (returning the provider name and exact candidate **SourceDocument** snippets for confirmation first). During unified quizzes prior to batch confirmation, follow-up prompts are barred from revealing keys or hints unless the student explicitly converts the item to aided practice (`5.3`, `T02`). Optional single-user `ACCESS_TOKEN` header guards self-hosted deployments.

5. **`WorkbenchUI` (React 19 + Vite SPA + Tauri v2 Client Module)**
   - **Interface**: Single responsive SPA (`ADR-0001`) rendering three panes on wide viewports (`Scope & Policy` | `Study & Quiz Stream` | `Citation & Interactive Diagram`) and collapsing cleanly to one scroll column at `360px` without floating action bars over content.
   - **Invariants**: Writes every **DraftSubmission** edit immediately to IndexedDB before background FastAPI sync (`<200ms` visible feedback; surfaces *"尚未保存"* with intact input if sync fails). Ships static bundle directly to Web and into `Tauri v2` desktop (Windows `.exe`/`.msi`) and mobile (Android `.apk`) shells with a configurable `Server URL` connection screen.

### 2. Core Data Schema Concepts (PostgreSQL 17)

- `spaces` (`ON DELETE CASCADE` root): subject metadata, active **StudyMode**, **Scope** config, **ActiveConvention** map, **OutboundConsent** state.
- `source_documents` & `source_chunks`: tied to `space_id`, storing `page_no`, `parse_status` (`ok` | `scan_empty`), raw text, `jieba` `tsvector`, and `vector(1024)` embedding; `excluded_pages` array on `source_documents`.
- `topics` & `convention_conflicts`: per-space knowledge units, estimated minutes, importance tier, and conflicting **Citation** pairs.
- `questions`: tied to `space_id` and primary `topic_id`, recording provenance (`curated` | `imported` | `ai_generated`), `verification_status`, variant parent relation, convention-keyed standard answers, **TwoStepHint** pair, verification script/audit trace, and **Citation** pointer.
- `quiz_drafts`, `submission_batches` (unique batch token per space), `attempts` (immutable append-only records), and `disputes` (separate audit rows toggled without mutating raw attempts).

## Testing Decisions

- **Philosophy**: Test observable behavior exclusively across pre-agreed public seams using independent literal expectations—never mock internal collaborators, never assert on private helpers or call counts, and never write tautological assertions. Every coding slice obeys `Ponytail (full)` + Red → Green vertical `/tdd`.
- **Pre-agreed Seams**:
  1. **Seam 1 (`LearningLedger` pure domain interface)**: Fast zero-I/O unit suite verifying `BatchAnswerSheet` parsing (`T02`), batch idempotency (`T03`), hint vs. independent **MasteryEvidence** replay (`T04`), **ConventionConflict** suspension & **Dispute** rollback (`T05`, `R08`), **SprintOverlay** isolation (`T06`), and **IndependentRetestPassRate** calculation (`8.2`).
  2. **Seam 2 (`KnowledgeVault` against real test PostgreSQL `pgvector` + `HashFakeEmbedder`)**: Verifies PDF text/scan anomaly detection (`R02`), SQL-enforced **ExcludedPage** zero-recall (`T01`), RRF hybrid retrieval ranking on mixed Chinese + `rear`/`mod` formulas, and cross-**Space** isolation & cascade purge (`T08`).
  3. **Seam 3 (`VerificationSandbox` port across both adapters)**: Verifies valid Python/`SymPy` scripts promote variants to `rule_verified` while wrong keys, syntax errors, timeouts, or network attempts degrade safely to `unverified`.
  4. **Seam 4 (`TutorWorkflow` via FastAPI `httpx.AsyncClient` HTTP + SSE)**: End-to-end backend acceptance tests with `DeterministicFakeLLM` + real PostgreSQL covering `T01–T08`, **OutboundConsent** blocking, pre-submit zero-leakage guardrails, mid-stream LLM failure recovery (`T07`), plus the **Golden Evaluation Suite** over the curated 408 fixture set.
  5. **Seam 5 (`WorkbenchUI` via Playwright at `1440px` and `360px` viewports)**: Verifies keyboard quiz entry, no-floating-occlusion readability, circular-queue step visualizer, IndexedDB refresh/sprint draft preservation (`T06`), and `<200ms` local selection feedback.

## Out of Scope

- Full four-subject commercial question banks, multi-year 408 past-exam heatmaps, and full knowledge-graph visualization (`P1`).
- Subject-specialized English word-sense flashcards, Math freehand derivation grading, and Politics material-argumentation rubrics (`P1`).
- Multi-tenant user registration, OAuth, billing, spaced-repetition scheduling algorithms, open agent marketplaces, arbitrary student-editable code execution IDEs, and exam score prediction (`P2`).

## Further Notes

- Development order follows `docs/product-requirements.md` §8.3: lock deterministic offline sample loop first, layer real document hybrid RAG and sandbox-verified generation second, and gate multi-platform packaging on `T01–T08` + §7.2 quality checks.
