# VeraFolio · 知隅 v0.3.0

Release the [v0.2 work](../v0.2-full-platform-upgrade/spec.md) and issues 18 through 21 together as `v0.3.0`. Keep the original issue numbers, empty first launch and migration completed in [#22](../v0.2-full-platform-upgrade/issues/22-verafolio-project-migration.md). [Issue 15](../v0.2-full-platform-upgrade/issues/15-three-platform-packaging-and-v0.2-release.md) covers this single release. This replaces the earlier plan for a separate `v0.2.0` release.

Localize the interface in `zh-CN` and `en-US`. Switching languages preserves user data, source material, questions, lessons, generated results and the model output preference. Publish the README, user documentation and release notes in Chinese only.

## Scope

- [18. Reading and tutoring](issues/18-reading-and-tutoring.md) adapts the workbench to each pane and gives learners control of conversations, reading, memory evidence and proposed revisions.
- [19. Mistake review and planning](issues/19-mistake-review-and-planning.md) keeps a persistent mistake book, schedules spaced reviews and exports reviews and tasks to calendars.
- [20. Model reliability and usage](issues/20-model-reliability-and-usage.md) handles provider failures, incomplete responses, tool validation, context budgets and private usage accounting.
- [21. Retrieval, sources and diagnostics](issues/21-retrieval-sources-and-diagnostics.md) adds textbook retrieval, cited media study, linked sources, research discovery and a command line.

## Shared constraints

Use DeepTutor only as a read-only reference for architecture and interactions. Adapt the relevant behavior to VeraFolio's existing modules. Keep a single workbench and the subject-independent core. Preserve zero-server **LocalVault** operation on Web, Windows and Android, HLC-ordered **SyncEnvelope** convergence and deterministic **LearningLedger** replay. Enforce **Space** isolation, **ExcludedPage** filters, verifiable **Citation** links and **OutboundConsent** for each external destination. Keep private study data and credentials out of logs and screenshots. Use file names or relative locations in product-generated text, errors, logs, demonstrations and public documentation. Preserve ordinary web URLs and learner-authored text.

Apply Ponytail in full mode and `academic-humanizer` for prose. Use red-green TDD at the five existing seams only. Keep synthetic fixtures in isolated tests. Verify both interface languages in the running production build at 1440x900 and 360x800 on a fresh database and after importing public project documentation through the UI. Capture and inspect actual screenshots, fix defects and recapture affected views. Keep controls accessible with a keyboard and touch, preserve in-flow study actions and respect the mobile safe area. Use one Study tools entry and a secondary page of task cards when less frequent actions crowd out the chapter list. Keep due reviews directly accessible. Record tests and visual evidence for each ticket.

## Verification

Use [incremental testing](../../AGENTS.md#测试范围) for each change and the combined release. Reuse evidence for unchanged behavior. For a merge, cover conflicts and new interactions only. Choose the fewest examples that address a concrete risk. A full run requires an explicit user request.

Exercise review scheduling, replay and sync through LearningLedger, SyncEngine and LocalVault. Check ingestion, citation scope and interrupted source updates through KnowledgeVault and LocalVault. Exercise model consent, provider recovery and streamed events through TutorWorkflow and SyncHub. For sandbox changes, check VerificationSandbox against the isolated runner. Use WorkbenchUI for keyboard, touch, layout, accessibility and offline study. Check CLI stdout separately as specified in #21.

Before publishing, verify the production build through real study workflows, run end-to-end checks on Windows and Android and complete both `Standards` and `Spec` reviews across the combined scope.
