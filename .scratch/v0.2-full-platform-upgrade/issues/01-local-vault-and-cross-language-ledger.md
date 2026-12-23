# 01: LocalVault Standalone Storage & Cross-Language LearningLedger Parity

**What to build:** A student opening OpenMind on Web, Windows, or Android with zero backend server or Docker container running can enter a seeded demonstration **Space** or create a new subject **Space** immediately, import pasted study notes, take quizzes via **BatchAnswerSheet** or single-question practice, view replay-derived **MasteryState** and **RemediationQueue**, and reload or restart the app with all workspaces, documents, **DraftSubmission** progress, **Attempt** records, **Dispute** flags, and **ActiveConvention** choices persisted locally inside **LocalVault**. Both the standalone TypeScript **LocalVault** engine and the Python server engine produce identical mastery and queue results across a shared golden replay corpus.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Launching Web, Windows, or Android without configuring a server URL opens directly into standalone **LocalVault** mode (never blocking behind a mandatory backend connection gate).
- [ ] **LocalVault** persists **Space** records, **SourceDocument** units, **ExcludedPage** selections, **Question** pools, **DraftSubmission** state, **Attempt** facts, **Dispute** flags, and **ActiveConvention** choices across page reloads and app restarts (native SQLite on Tauri targets; OPFS/IndexedDB SQLite on Web).
- [ ] Shared cross-language golden JSON replay fixtures execute against both Python and TypeScript `LearningLedger` engines with identical **MasteryState**, **MasteryEvidence**, **RemediationQueue**, **SprintOverlay**, and **IndependentRetestPassRate** outputs (Seam 1).
- [ ] Deleting a **Space** in standalone mode purges every contained document, draft, and **Attempt** without affecting sibling **Space** instances (`T08` parity at Seam 2 and Seam 5).
- [ ] Playwright E2E tests at `1440x900` and `360x800` verify a complete zero-server study round (create **Space**, import text, complete **BatchAnswerSheet**, enter remediation, reload browser, confirm preserved **MasteryState**) at Seam 5.
