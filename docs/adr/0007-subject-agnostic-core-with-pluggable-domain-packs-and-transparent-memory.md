# Keep the core subject-agnostic via declarative DomainPacks and store personalization as three-layer transparent LearnerMemory

VeraFolio must serve as a general-purpose learning workbench while offering deep exam workflows for **11408** (Math I, English I, 408, Politics) and **National Civil Service (`Guokao`, 行测 + 申论)** backed by local structured banks such as `D:\Study\ExamQuestionBank`, plus proactive study guidance. We decided to keep all core database tables, `LearningLedger`, `KnowledgeVault`, `LocalVault`, and `WorkbenchUI` strictly subject-agnostic, mounting exam specializations exclusively as pluggable **DomainPack** bundles that package standard `agentskills.io` `SKILL.md` playbooks, **Topic** trees, **ActiveConvention** presets, rubrics, and question-bank adapters. In parallel, we store **LearnerMemory** as inspectable, user-editable files/records across three tiers (`L1` append-only trace, `L2` evidence-linked surface facts, `L3` `LearnerProfile.md`) rather than an opaque vector memory store, and require every **ProactiveBrief** trigger to cite deterministic `LearningLedger` or `L3` evidence.

## Considered Options

- **Add 11408 and Guokao columns and hardcoded branches inside core modules**: Couples core mastery and UI code to two Chinese exams, making general-purpose technical book or course spaces second-class and duplicating grading pipelines.
- **Store learner personalization inside a hidden embedding store and trigger proactive nudges on idle timers**: Produces unexplainable persona drift that the learner cannot audit or edit, and creates noisy interruptions unrelated to actual **MasteryState** gaps.

## Consequences

- Importers for `D:\Study\ExamQuestionBank` (`Obsidian-v2` and `DeepTutor-v2`) map `待核` flags (`NO_ANSWER`, `STEM_MISSING`, `MODULE_UNRESOLVED`, `SOLUTION_MISALIGNED`) and `疑点` annotations directly to `unverified` or suspended status so incomplete historical items never corrupt **MasteryState**; when `D:\Study` is absent (for example on CI or fresh Android installs), **DomainPack** tests and demos run against bundled miniature fixtures.
- Learners can inspect and edit `L3` `LearnerProfile.md` directly in the UI, and disabling **ProactiveBrief** or deleting a **Space** leaves zero orphaned memory edges.
