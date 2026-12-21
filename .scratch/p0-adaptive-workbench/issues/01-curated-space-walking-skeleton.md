# 01: Curated Space Walking Skeleton, Chapter Walkthrough & Three-Pane Workbench

**What to build:** A student opening OpenMind for the first time can enter a curated 408 "Stack & Queue" **Space** immediately without prior course setup, switch cleanly between isolated subject **Space** instances (such as 408 and Math I) without mixing **Scope** or progress, toggle **StudyMode** (*learn_then_test* vs. *direct_test*), read chapter explanation cards, expand a single step explanation in place and return to the exact card position, open inline **Citation** passages, and step forward, backward, or reset the 8-slot circular-queue pointer wrap-around diagram without altering study state—rendered in a three-pane layout on wide screens and a single scroll column at `360px` with every control inside normal document flow.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] First visit offers direct entry into the curated 408 "Stack & Queue" **Space** within two actions (`R01`).
- [ ] Creating or switching to a second **Space** keeps active **Scope**, chapters, and reading position strictly isolated (`R01`, `T01`).
- [ ] Active **Scope** (subject, chapter, four-subcourse 408 coverage summary, **StudyMode**) remains continuously visible (`R01`).
- [ ] In *learn_then_test* **StudyMode**, quiz prompts are withheld until the student confirms chapter walkthrough completion, while *direct_test* opens assessment immediately (`R04`).
- [ ] Clicking *"how did this step come about?"* on a walkthrough card expands only that step in place and collapses back to the original card position without repeating the chapter (`R03`).
- [ ] Clicking a **Citation** trigger expands the supporting textbook page and passage inline and restores focus when closed (`4.1`).
- [ ] The circular-queue diagram displays slots `0..7`, `front = 6`, `rear = 1`, supports single-step forward (`6 -> 7 -> 0` stopping before `1`), single-step back, and reset, and leaves study records untouched (`4.3`).
- [ ] All action buttons stay inside normal document flow (zero floating bars occluding text) across `1440px` three-pane and `360px` single-column viewports (`4.1`, `7.2`), verified through Seam 4 and Seam 5.
