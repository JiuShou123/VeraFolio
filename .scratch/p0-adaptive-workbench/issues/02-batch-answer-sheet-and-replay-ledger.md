# 02: BatchAnswerSheet, Deterministic Grading, Replay MasteryState & Draft Recovery

**What to build:** A student taking a chapter quiz can select answers via inline buttons or compact **BatchAnswerSheet** shorthand (`A, B?, ?, 跳, D`, `√`, `×`, full/half-width punctuation, comma/newline delimiters), preview exact positional alignment before confirming submission, recover their **DraftSubmission** intact across refreshes or disconnects without auto-submitting, submit idempotently even under duplicate clicks or retries, and immediately inspect deterministic objective grading, replay-derived **MasteryState** per **Topic**, prioritized **RemediationQueue**, and **IndependentRetestPassRate** summary.

**Blocked by:** 01: Curated Space Walking Skeleton, Chapter Walkthrough & Three-Pane Workbench

**Status:** ready-for-agent

- [ ] Entering `A,,?,跳,D` preserves the blank at question 2 without shifting questions 3–5, flags excess tokens (`> N`) as blocking errors in text and styling, and requires explicit blank confirmation before submission (`R05`, `5.1`, `T02`).
- [ ] Prior to confirmed batch submission, standard answers, explanations, and solution-revealing hints are never exposed (`R04`, `T02`).
- [ ] Refreshing the client after entering partial answers restores identical question order, option order, and **DraftSubmission** within `<200ms` local UI feedback without auto-submitting (`R10`, `7.2`, `T06`).
- [ ] Submitting the4.3 sample (`A, B?, ?, 跳, D`) twice with the same batch identity records exactly one batch of five **Attempt** facts: 2 right (`Q1` confident, `Q2` uncertain), 1 wrong (`Q5`), 1 unknown (`Q3`), 1 self-skipped (`Q4`) (`T03`).
- [ ] Replay-derived **MasteryState** keeps self-skipped `Q4` as *unverified* (never mastered), places only `Q2`, `Q3`, and `Q5` into the **RemediationQueue**, and computes **IndependentRetestPassRate** with all three weak items in the denominator (`4.3`, `5.1`, `8.2`), verified through Seam 1, Seam 4, and Seam 5.
