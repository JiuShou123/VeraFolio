# 19: Mistake Review and Study Planning

**What to build:** Keep mistakes available for deliberate practice and let learners organize their work offline. Apply the [shared constraints](../spec.md). Consult DeepTutor's `QuestionBankSection`, `PracticePage`, `services/practice/scheduler.py`, `TopicAtlas`, `KanbanBoard`, `CalendarPage` and `services/calendar/ics.py`.

**Integration baseline:** [Workbench redesign](../../v0.2-full-platform-upgrade/issues/17-verafolio-workbench-redesign.md). This issue is part of the [combined v0.3.0 release](../spec.md).

**Status:** resolved

## Acceptance Criteria

- [x] A dedicated mistake book supports category and uncategorized filters. A correct retry keeps the entry active until the learner explicitly marks it conquered. That action changes only its review status and cannot grant **MasteryEvidence**.
- [x] Schedule spaced practice with an SM-2 style algorithm. Keep the complete review history. Apply a `_SAME_SESSION_DAYS` guard so repeated practice in one session cannot inflate the interval.
- [x] A banner at the top shows reviews due today and starts the due set in one action.
- [x] A three-column board supports To do, In progress and Done, keyboard movement between columns, archiving and restoring tasks. The board and calendar work offline without a model.
- [x] Export both scheduled reviews and tasks as standard RFC 5545 `.ics` events compatible with Apple Calendar, Google Calendar and Outlook.
- [x] Persist all mistake, category, review, schedule, task and archive state in **LocalVault** and synchronize through **SyncEnvelope**. Verify reload, divergent offline edits, repeated delivery and convergence without changing deterministic **LearningLedger** replay.
- [x] Test scheduling, calendar output and user workflows through the agreed seams. Inspect actual desktop and mobile captures in both languages with due reviews and archived tasks.

## Answer

本地错题本分别记录作答、复习和状态。按时到期的题可以直接开始。看板与日历可离线使用。同步保留未变页面的记录，按原页版本识别两端独立恢复的同一题。

## Comments

2026-12-24 · 同名资料的自动考点分开显示，手工考点保留原名。旧版本已清除的数据不凭空重建。[验收记录](../verification.md#planning)
