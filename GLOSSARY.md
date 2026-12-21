# OpenMind

OpenMind is an adaptive exam-sprint learning workbench that guides a student from studying personal materials to independently solving an unseen question on every weak knowledge point.

## Workspace & Materials

**Space**（学习空间）:
An isolated workspace for one exam subject (such as 408 or Math I) holding its own materials, **Topic** catalog, **Attempt** history, **ActiveConvention** choices, and **OutboundConsent**. Deleting a **Space** permanently removes everything inside it without affecting any other **Space**.
_Avoid_: Project, notebook, course, folder, account

**Scope**（学习范围）:
The explicit subset of chapters and **Topic** items currently active for a study round within a **Space**, always visible so the system never silently narrows to the most recent conversation subject.
_Avoid_: Filter, context, syllabus

**Topic**（考点）:
A single testable knowledge unit within a **Space** (for example, *circular queue full condition*) against which **MasteryState** and **MasteryEvidence** are tracked.
_Avoid_: Tag, node, skill, concept

**SourceDocument**（学习资料）:
A user-imported document or pasted text belonging to one **Space**, partitioned into numbered pages or paragraphs with explicit parse status (parsed text vs. unparsed scan requiring manual paste).
_Avoid_: File, attachment, resource

**ExcludedPage**（排除页）:
A page of a **SourceDocument** explicitly marked out of bounds by the student so it is never retrieved, cited, or used to generate questions.
_Avoid_: Hidden page, deleted page, ignored chunk

**Citation**（原文证据）:
A verifiable pointer to an exact page or paragraph span inside an active **SourceDocument** within the same **Space** that backs an explanation, convention, or **Question** answer.
_Avoid_: Reference, link, snippet

**ConventionConflict**（教材约定冲突）:
A detected contradiction between two **SourceDocument** passages in the same **Space** over a formal definition (such as whether `rear` points to the last element or the next write slot), which suspends automatic scoring on affected **Topic** items until resolved.
_Avoid_: Ambiguity, doc mismatch, error

**ActiveConvention**（生效约定）:
The definition explicitly chosen by the student within a **Space** to resolve a **ConventionConflict**, governing all subsequent grading and explanations for that **Topic**.
_Avoid_: Default rule, preference

**OutboundConsent**（外发授权）:
A revocable, **Space**-scoped permission granted by the student after previewing the external model provider and exact **SourceDocument** passages to be transmitted; without it, local study and verified-question practice still function offline.
_Avoid_: Privacy toggle, API permission

## Questions & Verification

**Question**（题目）:
A discrete assessment item tied to one primary **Topic**, carrying its provenance (curated sample, student-imported, or AI-generated), **VerificationStatus**, **TwoStepHint**, and answer **Citation**.
_Avoid_: Problem, exercise, card, prompt

**VariantQuestion**（变式题）:
A distinct **Question** on the same primary **Topic** that alters conditions or solving direction (never merely shuffling option order) to test genuine transfer after remediation.
_Avoid_: Clone, retry question, similar problem

**VerificationStatus**（核验状态）:
The trust tier of a **Question**: *curated* (human-checked), *user_confirmed* (imported with student-verified key), *rule_verified* (confirmed by a deterministic check), or *unverified* (practice-only AI draft barred from altering **MasteryState**).
_Avoid_: Quality score, confidence score, approval flag

**TwoStepHint**（两步提示）:
Progressive scaffolding during remediation practice where Step 1 gives the reasoning direction and Step 2 reveals a key intermediate state, while preserving the final deduction for the student.
_Avoid_: Spoiler, partial answer, tip

## Study Flow & Answering

**StudyMode**（学习节奏模式）:
The student-chosen pacing rule for a session: *learn_then_test* (complete chapter walkthrough before one unified quiz), *direct_test* (quiz immediately), or *practice_one_by_one* (interleaved single-question practice).
_Avoid_: Difficulty, workflow type, template

**BatchAnswerSheet**（批量答题卡）:
An inline submission surface accepting button picks or compact shorthand (`A`, `B?`, `?`, `跳`, blanks) across a multi-question set, preserving positional alignment on empty slots and previewing parsed intent before final confirmation.
_Avoid_: Quiz form, chat reply, answer string

**DraftSubmission**（未交卷草稿）:
In-progress selections, option order, and hint usage persisted locally and in the session before final submission, never auto-graded on refresh or mode switch.
_Avoid_: Temp state, cache

**Attempt**（作答记录）:
An immutable, idempotently recorded fact of one confirmed submission on a **Question**, capturing chosen answer, **ConfidenceFlag**, whether a **TwoStepHint** or solution was viewed, and batch identity.
_Avoid_: Score, result, grade, log

**ConfidenceFlag**（作答信心标记）:
The student's self-reported certainty attached to an **Attempt**: *confident* (unmarked choice), *uncertain* (`B?`), *unknown* (`?`), *self_skipped* (`跳`, claiming prior knowledge without proof), or *unanswered* (blank).
_Avoid_: Guess rate, probability

**Dispute**（题目异议）:
A student flag contesting a **Question**'s answer key or grading, immediately excluding that **Attempt** from **MasteryState** derivation until the key is confirmed or corrected.
_Avoid_: Bug report, feedback, appeal

**SprintOverlay**（限时冲刺视图）:
A temporary time-boxed queue (such as *"10 minutes left"*) layered over the active session that selects high-priority tasks fitting the time budget while leaving the underlying **Scope** and **DraftSubmission** intact.
_Avoid_: Study schedule, calendar plan, timer mode

## Mastery & Remediation

**MasteryEvidence**（掌握证据）:
A qualifying **Attempt** on a verified **Question** answered right on the first submission without viewing any **TwoStepHint** or solution and with a *confident* **ConfidenceFlag**.
_Avoid_: XP, points, mastery percentage

**MasteryState**（考点掌握状态）:
The deterministic status of a **Topic** derived by replaying its valid **Attempt**, **Dispute**, and **ActiveConvention** history: *unverified*（未验证）, *needs_remediation*（待补）, *needs_verification*（待独立验证）, *provisionally_mastered*（暂时掌握，最近两次有效作答在不同题上取得 **MasteryEvidence** 且至少一题为新 **VariantQuestion**）, or *conflict_suspended*（冲突/争议挂起）.
_Avoid_: Mastery score, proficiency percentage, skill level

**RemediationQueue**（补弱队列）:
The ordered list of **Topic** items awaiting targeted explanation and **VariantQuestion** retesting, prioritizing *needs_remediation* before *needs_verification*, while excluding *self_skipped* items for the current round without marking them mastered.
_Avoid_: Wrong-answer book, review deck, todo list

**IndependentRetestPassRate**（补弱后新题独立通过率）:
The primary outcome metric for a round: the fraction of **RemediationQueue** items whose first unseen, verified **VariantQuestion** after explanation yields **MasteryEvidence**, reporting aided completions, missing questions, and dropouts separately.
_Avoid_: Accuracy, pass rate, predicted exam score
