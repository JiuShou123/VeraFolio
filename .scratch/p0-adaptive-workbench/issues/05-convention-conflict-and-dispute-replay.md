# 05: ConventionConflict Suspension & Attempt Dispute Replay

**What to build:** When two **SourceDocument** passages inside the same **Space** define conflicting textbook conventions on a **Topic** (such as whether circular-queue `rear` points to the last element or the next write slot), automatic grading on that **Topic** suspends immediately and presents both **Citation** passages side by side until the student locks an **ActiveConvention** for the **Space**; likewise, a student can flag or withdraw a **Dispute** on any graded **Attempt** to immediately exclude it from **MasteryState** replay while keeping raw submission history separate from answer-key corrections.

**Blocked by:** 02: BatchAnswerSheet, Deterministic Grading, Replay MasteryState & Draft Recovery; 04: SourceDocument PDF Ingestion, ExcludedPage Hybrid RAG & Cascade Space Deletion

**Status:** ready-for-agent

- [ ] Conflicting textbook conventions on a **Topic** create an unresolved **ConventionConflict** that places the **Topic** into *conflict_suspended* **MasteryState**, withholds automatic score penalties, and displays both supporting **Citation** spans side by side (`5.3`, `T05`).
- [ ] Selecting an **ActiveConvention** resolves the **ConventionConflict** for that **Space** and recalculates **MasteryState** via event replay exclusively for affected **Topic** items (`5.3`, `T05`).
- [ ] Raising a **Dispute** on a graded **Attempt** immediately removes its impact from **MasteryState** and **RemediationQueue** derivation while preserving the original **Attempt** record alongside any subsequent key update (`R08`, `5.1`, `T05`), verified through Seam 1, Seam 2, and Seam 4.
