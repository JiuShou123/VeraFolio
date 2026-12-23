# 17: VeraFolio · 知隅 Workbench Redesign

**What to build:** Redesign the workbench around the approved VeraFolio icon and wordmark. A learner should be able to open a space, recognize the current study task, continue or retest, and inspect supporting evidence without losing their place. Rework typography, layout, navigation and the placement of commands throughout the study loop.

**Blocked by:** 16: Apply VeraFolio · 知隅 Brand Identity, Pure-Vector Art-Wordmark & Multi-Platform Icon Suite

**Status:** claimed

**Implementation plan:** [Six ordered stages and shared acceptance checks](../../verafolio-design-system/spec.md). Keep this issue open until UI-01 through UI-06 and all criteria below pass.

## Acceptance Criteria

- [ ] Revise `DESIGN.md` and the shared semantic design tokens using the approved icon and wordmark. Set navy `#131C2E` on paper `#FAFAF9` with blue and jade accents and restrained amber for attention. Define an offline Chinese and Latin editorial type hierarchy for headings, sustained reading, labels, annotations and numbers.
- [ ] Rework navigation and workflows end to end. Keep the branded 52px toolbar, collapsible sources and outline, central reading, quizzes and review, and collapsible tools for evidence and the ledger. Give each study state a clear primary action such as Continue or Retest. Place commands beside the content they affect and reduce competing cards. Keep AI tutoring, ink, domain packs, memory, settings, sync and all existing tools reachable.
- [ ] Preserve three desktop panes and three in-flow mobile segments with one column visible at a time. Keep controls in document flow with 44px touch targets, visible keyboard focus, safe-area spacing, reduced motion, readable contrast and text labels for status. Check both `zh-CN` and `en-US`. No floating controls.
- [ ] Apply the local `frontend-design` and `ui-ux-pro-max` skills, visually critique the running UI and address findings. Update the documentation with actual desktop and mobile screenshots. Use Seam 5 Playwright checks at `1440x900` and `360x800` to verify navigation, core workflows and access to existing features without weakening regression coverage.
