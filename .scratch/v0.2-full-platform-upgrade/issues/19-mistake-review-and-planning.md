# 19: Mistake Review and Study Planning

**What to build:** Keep mistakes available for deliberate practice and let learners organize their work offline. Apply the [shared constraints](../spec.md). Consult DeepTutor's `QuestionBankSection`, `PracticePage`, `services/practice/scheduler.py`, `TopicAtlas`, `KanbanBoard`, `CalendarPage` and `services/calendar/ics.py`.

**Blocked by:** 17: VeraFolio · 知隅 Workbench Redesign

**Status:** ready-for-agent

## Acceptance Criteria

- [ ] A dedicated mistake book supports category and uncategorized filters. A correct retry keeps the entry active until the learner explicitly marks it conquered. That action changes only its review status and cannot grant **MasteryEvidence**.
- [ ] Schedule spaced practice with an SM-2 style algorithm. Keep the complete review history. Apply a `_SAME_SESSION_DAYS` guard so repeated practice in one session cannot inflate the interval.
- [ ] A banner at the top shows reviews due today and starts the due set in one action.
- [ ] A three-column board supports To do, In progress and Done, keyboard movement between columns, archiving and restoring tasks. The board and calendar work offline without a model.
- [ ] Export both scheduled reviews and tasks as standard RFC 5545 `.ics` events compatible with Apple Calendar, Google Calendar and Outlook.
- [ ] Persist all mistake, category, review, schedule, task and archive state in **LocalVault** and synchronize through **SyncEnvelope**. Verify reload, divergent offline edits, repeated delivery and convergence without changing deterministic **LearningLedger** replay.
- [ ] Test scheduling, calendar output and user workflows through the agreed seams. Inspect actual desktop and mobile captures in both languages with due reviews and archived tasks.
