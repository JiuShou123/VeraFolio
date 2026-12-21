# 07: LangGraph Stateful TutorWorkflow, SSE Streaming, OutboundConsent & Golden Eval Suite

**What to build:** Unify live AI tutoring, grounded follow-up Q&A, quiz `interrupt`/resume checkpointing, and on-demand **VariantQuestion** generation under a PostgreSQL-checkpointed `LangGraph` workflow streamed over SSE—gated strictly by revocable per-**Space** **OutboundConsent**, pre-submit zero-leakage quiz guardrails, graceful mid-stream outage recovery, and an automated Golden Evaluation Suite validating `T01–T08` over the curated 408 benchmark fixture.

**Blocked by:** 05: ConventionConflict Suspension & Attempt Dispute Replay; 06: VerificationSandbox & Rule-Verified VariantQuestion Pipeline

**Status:** ready-for-agent

- [ ] Before the first external model request in a **Space**, the student sees the model provider name and exact **SourceDocument** passages queued for transmission (excluding **ExcludedPage** items and other **Space** materials) and can cancel or later revoke **OutboundConsent** while retaining full offline verified-question functionality (`7.2`).
- [ ] Asking a question during an unsubmitted unified chapter quiz logs the doubt for post-submission review without leaking the answer or hints, unless the student explicitly confirms converting that question into aided practice (`5.3`, `T02`).
- [ ] Streaming generation lasting over 2 seconds surfaces live progress and a working cancel action; if the model service fails mid-request, existing **DraftSubmission** data, deterministic grading of standard items, and history stay intact and retrying does not duplicate **Attempt** records (`5.3`, `7.2`, `T07`).
- [ ] Automated `pytest` Golden Evaluation Suite runs deterministically over the §8.1 golden dataset (curated chapter, 5 quiz items, 6 variants, scan-page PDF, deliberate `rear` **ConventionConflict**) asserting 0% **ExcludedPage** recall, 0% cross-**Space** leakage, 0% pre-submit answer leakage, 100% conflict suspension accuracy, and sandbox verification gating (`8.1`), verified through Seam 4.
