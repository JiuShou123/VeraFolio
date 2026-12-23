# 17: VeraFolio · 知隅 Workbench Redesign

**What to build:** Redesign the workbench around the approved VeraFolio icon and wordmark. A learner should be able to open a space, recognize the current study task, continue or retest, and inspect supporting evidence without losing their place. Rework typography, layout, navigation and the placement of commands throughout the study loop.

**Blocked by:** 16: Apply VeraFolio · 知隅 Brand Identity, Pure-Vector Art-Wordmark & Multi-Platform Icon Suite

**Status:** resolved

**Implementation plan:** Implement #17 as one workbench redesign. Follow the layout, typography, spacing and controls in DeepTutor at `D:/Projects/DeepTutor`, commit `37d9d98`. Compare `docs/media/screenshots/dev/book-detail.png` and `appearance.png` with the corresponding `web/app/(workspace)/learning/books/` and `web/features/settings/sections/AppearanceSettingsSection.tsx` views. Adapt the reading workspace and appearance settings to VeraFolio's approved branding, light and dark themes, and existing workflows. Preserve business logic, data and sync formats, consent, accessibility and offline operation. Fonts and runtime assets must work locally.

Verify the running workbench with synthetic data. Capture and inspect light and dark screenshots at both 1440x900 and 360x800, check both languages, and record findings, fixes and fresh captures. Check scrolling, keyboard focus and motion in use. Run the locked build and full frontend regression suite including standalone and Hub, and report commands, counts and results. Attach reviewed desktop and mobile screenshots to the documentation.

The [six-stage plan](../../verafolio-design-system/spec.md) stopped before completion. UI-01 through UI-06 are superseded and do not gate #17 or #15. Resolve #17 only after all criteria below and the checks above pass. #15 still depends on #17 being resolved.

## Acceptance Criteria

- [x] Revise `DESIGN.md` and the shared semantic design tokens using the approved icon and wordmark. Set navy `#131C2E` on paper `#FAFAF9` with blue and jade accents and restrained amber for attention. Define an offline Chinese and Latin editorial type hierarchy for headings, sustained reading, labels, annotations and numbers.
- [x] Rework navigation and workflows end to end. Keep the branded 52px toolbar, collapsible sources and outline, central reading, quizzes and review, and collapsible tools for evidence and the ledger. Give each study state a clear primary action such as Continue or Retest. Place commands beside the content they affect and reduce competing cards. Keep AI tutoring, ink, domain packs, memory, settings, sync and all existing tools reachable.
- [x] Preserve three desktop panes and three in-flow mobile segments with one column visible at a time. Keep controls in document flow with 44px touch targets, visible keyboard focus, safe-area spacing, reduced motion, readable contrast and text labels for status. Check both `zh-CN` and `en-US`. No floating controls.
- [x] Apply the local `frontend-design` and `ui-ux-pro-max` skills, visually critique the running UI and address findings. Update the documentation with actual desktop and mobile screenshots. Use Seam 5 Playwright checks at `1440x900` and `360x800` to verify navigation, core workflows and access to existing features without weakening regression coverage.
