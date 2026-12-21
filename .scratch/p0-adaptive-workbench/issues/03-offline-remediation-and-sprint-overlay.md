# 03: Offline Remediation Loop, TwoStepHint & Time-Boxed SprintOverlay

**What to build:** After submitting a quiz, a student can work through their **RemediationQueue** completely offline using pre-verified **VariantQuestion** items: viewing targeted mistake explanations and textbook **Citation** spans, requesting progressive **TwoStepHint** scaffolding (or revealing the full solution, which records aided completion rather than **MasteryEvidence**), solving an unseen **VariantQuestion** independently to earn **MasteryEvidence** and advance toward *provisionally_mastered*, or temporarily switching into and out of a 10-minute **SprintOverlay** without overwriting their active **Scope** or in-progress **DraftSubmission**.

**Blocked by:** 02: BatchAnswerSheet, Deterministic Grading, Replay MasteryState & Draft Recovery

**Status:** ready-for-agent

- [ ] Remediation practice offers Step 1 (reasoning direction) and Step 2 (key intermediate state) **TwoStepHint** controls; answering right after using any hint or marking uncertain (`?`) records aided completion (*needs_verification*) rather than independent **MasteryEvidence** (`4.3`, `5.1`, `T04`).
- [ ] Clicking *"view solution"* during remediation marks that **VariantQuestion** as solution-viewed and requires a different unseen **VariantQuestion** for subsequent independent verification (`4.3`, `5.1`).
- [ ] Independently answering an unseen verified **VariantQuestion** right with *confident* **ConfidenceFlag** and zero hints records **MasteryEvidence**, updates **IndependentRetestPassRate** (distinguishing independent passes, aided completions, and missing questions), and promotes a **Topic** to *provisionally_mastered* once two consecutive valid attempts pass two distinct verified questions including at least one **VariantQuestion** (`4.3`, `5.1`, `8.2`, `T04`).
- [ ] When no unseen verified **VariantQuestion** remains in the pool and external generation is unavailable, the **Topic** honestly displays *"pending question"* rather than re-serving the original question (`4.3`, `R07`).
- [ ] Entering a 10-minute **SprintOverlay** previews covered vs. deferred items within the time budget (never claiming full 4-course completion when truncated), and exiting restores the original **Scope** and any unsubmitted **DraftSubmission** untouched (`R09`, `5.2`, `T06`), verified through Seam 1, Seam 4, and Seam 5.
