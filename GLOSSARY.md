# VeraFolio · 知隅

VeraFolio is a subject-agnostic adaptive learning workbench. It guides a student from personal study materials to independently solving an unseen question on every weak knowledge point.

## Workspace & Materials

**Space**（学习空间）:
An isolated workspace for any subject or exam domain (for example, 408, Math I, English, or a technical book). Each **Space** owns its materials, **Topic** catalog, **Attempt** history, **ActiveConvention** choices, and **OutboundConsent**; deleting it removes all contained records without affecting other **Space** instances.
_Avoid_: Project, notebook, course, folder, account

**Scope**（学习范围）:
The explicit subset of chapters, sub-units, and **Topic** items active for a study round within a **Space**. It stays visible so the system never silently narrows to the most recent conversation subject.
_Avoid_: Filter, context, syllabus

**Topic**（考点）:
A single testable knowledge unit within a **Space** (for example, *circular queue full condition*) against which **MasteryState** and **MasteryEvidence** are tracked.
_Avoid_: Tag, node, skill, concept

**SourceDocument**（学习资料）:
A user-imported document or pasted text belonging to one **Space**. It is partitioned into numbered pages or paragraphs with explicit parse status (parsed text vs. unparsed scan requiring manual paste).
_Avoid_: File, attachment, resource

**ExcludedPage**（排除页）:
A page of a **SourceDocument** marked out of bounds by the student so it is never retrieved, cited, or used to generate questions.
_Avoid_: Hidden page, deleted page, ignored chunk

**Citation**（原文证据）:
A verifiable pointer to an exact page or paragraph span inside an active **SourceDocument** in the same **Space** that backs an explanation, convention, or **Question** answer.
_Avoid_: Reference, link, snippet

**ConventionConflict**（教材约定冲突）:
A detected contradiction between two **SourceDocument** passages in the same **Space** over a formal definition (such as whether `rear` points to the last element or the next write slot). Until resolved, it suspends automatic scoring on affected **Topic** items.
_Avoid_: Ambiguity, doc mismatch, error

**ActiveConvention**（生效约定）:
The definition chosen by the student within a **Space** to resolve a **ConventionConflict**, governing subsequent grading and explanations for that **Topic**.
_Avoid_: Default rule, preference

**OutboundConsent**（外发授权）:
A revocable, **Space**-scoped permission bound to the chosen model, the request, and the exact **SourceDocument** passages. Sending a question grants permission for that request. The optional preview lists the data and lets the learner approve specific backup providers. Local study and verified practice work offline.
_Avoid_: Privacy toggle, API permission

## Questions & Verification

**Question**（题目）:
A discrete assessment item tied to one primary **Topic**. It carries its provenance (curated sample, student-imported, or AI-generated), **VerificationStatus**, **TwoStepHint**, and answer **Citation**.
_Avoid_: Problem, exercise, card, prompt

**VariantQuestion**（变式题）:
A distinct **Question** on the same primary **Topic** that alters conditions or solving direction (never merely shuffling option order) to test transfer after remediation.
_Avoid_: Clone, retry question, similar problem

**VerificationStatus**（核验状态）:
The trust tier of a **Question**: *curated* (human-checked), *user_confirmed* (imported with student-verified key), *rule_verified* (confirmed by a deterministic check), or *unverified* (practice-only AI draft barred from altering **MasteryState**).
_Avoid_: Quality score, confidence score, approval flag

**TwoStepHint**（两步提示）:
Progressive scaffolding during remediation practice. Step 1 gives the reasoning direction, and Step 2 reveals a key intermediate state, while leaving the final deduction to the student.
_Avoid_: Spoiler, partial answer, tip

## Study Flow & Answering

**StudyMode**（学习节奏模式）:
The student-chosen pacing rule for a session: *learn_then_test* (complete chapter walkthrough before one unified quiz), *direct_test* (quiz immediately), or *practice_one_by_one* (interleaved single-question practice).
_Avoid_: Difficulty, workflow type, template

**BatchAnswerSheet**（批量答题卡）:
An inline submission surface accepting button picks or compact shorthand (`A`, `B?`, `?`, `跳`, blanks) across a multi-question set. It preserves positional alignment on empty slots and previews parsed intent before final confirmation.
_Avoid_: Quiz form, chat reply, answer string

**DraftSubmission**（未交卷草稿）:
In-progress selections, option order, and hint usage persisted locally and in the session before final submission. It is never auto-graded on refresh or mode switch.
_Avoid_: Temp state, cache

**Attempt**（作答记录）:
An immutable, idempotently recorded fact of one confirmed submission on a **Question**. It records the chosen answer, **ConfidenceFlag**, whether a **TwoStepHint** or solution was viewed, and batch identity.
_Avoid_: Score, result, grade, log

**ConfidenceFlag**（作答信心标记）:
The student's self-reported certainty attached to an **Attempt**: *confident* (unmarked choice), *uncertain* (`B?`), *unknown* (`?`), *self_skipped* (`跳`, claiming prior knowledge without proof), or *unanswered* (blank).
_Avoid_: Guess rate, probability

**Dispute**（题目异议）:
A student flag contesting a **Question**'s answer key or grading. It immediately excludes that **Attempt** from **MasteryState** derivation until the key is confirmed or corrected.
_Avoid_: Bug report, feedback, appeal

**SprintOverlay**（限时冲刺视图）:
A temporary time-boxed queue (such as *"10 minutes left"*) layered over the active session. It selects high-priority tasks fitting the budget while leaving the underlying **Scope** and **DraftSubmission** intact.
_Avoid_: Study schedule, calendar plan, timer mode

## Mastery & Remediation

**MasteryEvidence**（掌握证据）:
A qualifying **Attempt** on a verified **Question** answered correctly on the first submission, without viewing any **TwoStepHint** or solution, and with a *confident* **ConfidenceFlag**.
_Avoid_: XP, points, mastery percentage

**MasteryState**（考点掌握状态）:
The deterministic status of a **Topic** derived by replaying its valid **Attempt**, **Dispute**, and **ActiveConvention** history: *unverified*（未验证）, *needs_remediation*（待补）, *needs_verification*（待独立验证）, *provisionally_mastered*（暂时掌握，最近两次有效作答在不同题上取得 **MasteryEvidence** 且至少一题为新 **VariantQuestion**）, or *conflict_suspended*（冲突/争议挂起）.
_Avoid_: Mastery score, proficiency percentage, skill level

**RemediationQueue**（补弱队列）:
The ordered list of **Topic** items awaiting targeted explanation and **VariantQuestion** retesting. It prioritizes *needs_remediation* before *needs_verification*, and excludes *self_skipped* items for the current round without marking them mastered.
_Avoid_: Wrong-answer book, review deck, todo list

**IndependentRetestPassRate**（补弱后新题独立通过率）:
The primary outcome metric for a round: the fraction of **RemediationQueue** items whose first unseen, verified **VariantQuestion** after explanation yields **MasteryEvidence**. Aided completions, missing questions, and dropouts are reported separately.
_Avoid_: Accuracy, pass rate, predicted exam score

## Ink & Study Outputs

**InkLayer**（手写笔迹层）:
Freehand stylus strokes and highlights anchored to a **SourceDocument** page or passage within a **Space** and persisted across sessions without altering the underlying source text.
_Avoid_: Drawing, doodle, overlay canvas

**Scratchpad**（演算草稿纸）:
An expandable stylus workspace paired with an active **Question** where a student writes intermediate derivations by hand and optionally submits the snapshot for step-level error diagnosis.
_Avoid_: Whiteboard, note pad, draftsubmission

**StudySummary**（资料信息汇总）:
A structured, **Citation**-backed synthesis of selected **Scope** materials separating core definitions, textbook conventions, formulas, and boundary pitfalls.
_Avoid_: Cheat sheet, abstract, digest

**GeneratedQuiz**（按需生成测验）:
A custom assessment set assembled on demand from chosen **Scope** chapters and **Topic** priorities, explicitly labeling each item's **VerificationStatus** so unverified items never alter **MasteryState**.
_Avoid_: Mock exam, random test, auto quiz

**FlashcardDeck**（记忆卡组）:
An exportable collection of active-recall cards derived either from a **StudySummary** or from weak and uncertain **Attempt** records, linking each card back to its supporting **Citation**.
_Avoid_: Word list, review notes, card pack

## Local-First & Sync

**LocalVault**（本地主库）:
The on-device persistent store holding **Space** boundaries, **SourceDocument** units, **Attempt** history, and **InkLayer** strokes so Web, Windows, and Android clients operate independently without a running server.
_Avoid_: Cache, local db, temp storage

**SyncEnvelope**（同步事件信封）:
An immutable, idempotently identified change record carrying a causal timestamp and **Space** scope so offline edits from multiple devices merge deterministically by replay without overwriting prior facts.
_Avoid_: Patch, diff, backup record

**SyncEndpoint**（同步通道）:
A user-configured synchronization target (such as a self-hosted hub or a WebDAV/S3 storage bucket) through which **SyncEnvelope** streams and content-addressed document blobs exchange across devices.
_Avoid_: Cloud drive, remote server, mirror

**WorkspaceManifest**（资料清单）:
The authoritative inventory of **SourceDocument** entries, parse status, and active index fingerprint inside a **Space**, consulted directly for file counts and presence checks rather than inferred from retrieved passages.
_Avoid_: File list, index stats, directory tree

**ReadinessMatrix**（能力就绪矩阵）:
The diagnostic summary classifying each study capability as ready, running on local fallback, or blocked by missing configuration.
_Avoid_: Health page, status widget, error list

## Interactive Visuals, Domain Packs & Memory

**MicroTutorThread**（划词微追问）:
A focused side conversation anchored to a selected sentence, formula, or block inside a **SourceDocument** or **StudySummary** that resolves local doubts without polluting the main session stream.
_Avoid_: Comment thread, popup chat, inline note

**InteractiveWidget**（交互式教学组件）:
A declarative, sandboxed visual block (diagram, coordinate construction, chart, or parameter simulation) embedded inside an explanation with interactive learner controls and a reset state, barred from mutating **MasteryState**.
_Avoid_: Embed, applet, raw HTML

**ExecutionTraceDiagram**（代码执行轨迹图）:
A step-by-step visual state graph derived deterministically from executing data-structure or algorithm code on concrete inputs inside an isolated sandbox, depicting nodes, array slots, and pointer transitions at each step.
_Avoid_: Flowchart, static UML, AI sketch

**VisualPractice**（原图识图练习）:
A **Question** anchored to one or two extracted **SourceDocument** figures or tables whose answer key is verified against cited source text without leaking visible answer cues.
_Avoid_: Image quiz, OCR test, picture card

**DomainPack**（学科特化包）:
A pluggable bundle of subject-specific **Topic** taxonomies, **ActiveConvention** presets, grading rubrics, importers, and `SKILL.md` instruction playbooks (such as 11408 or National Civil Service) mounted into a **Space** without altering the subject-agnostic core.
_Avoid_: Hardcoded mode, vertical edition, theme

**LearnerMemory**（三层透明记忆）:
An inspectable, human-editable three-tier personalization record linking raw study traces (`L1`), evidence-cited surface facts (`L2`), and a synthesized learner profile (`L3`).
_Avoid_: Hidden persona, black-box vector memory, profile cache

**ProactiveBrief**（主动督学简报）:
A ledger-grounded, dismissible study prompt (opening brief, stall nudge, or cross-topic synthesis challenge) triggered by deterministic **MasteryState** and **LearnerMemory** evidence rather than arbitrary timers.
_Avoid_: Push notification, pop-up ad, chatbot greeting
