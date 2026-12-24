# 17: VeraFolio · 知隅 Workbench Redesign

**What to build:** Apply the workbench redesign across the [combined v0.3.0 release](../../v0.3-study-workbench/spec.md), including issues 18 through 21. Open VeraFolio on an empty chat workspace. Learners can start a conversation, create a space or browse their materials. Opening a space brings up the study workspace for reading, practice and review.

**Blocked by:** 16: Apply VeraFolio · 知隅 Brand Identity, Pure-Vector Art-Wordmark & Multi-Platform Icon Suite

**Status:** resolved

**Implementation plan:** Match the layout, typography, spacing and controls in the read-only DeepTutor reference at commit `37d9d98`. Compare the home, learning and conversation views with `assets/figs/web-dev/overview.png`, `learning.png` and `chat.png`. Use `docs/media/screenshots/dev/book-detail.png` and `appearance.png` for reading and settings. Keep the approved VeraFolio icon and wordmark, local fonts and assets, offline operation, existing records, sync formats and consent checks.

Verify the running production build first on a fresh database, then after importing public project documentation through the UI. Capture and inspect light and dark screenshots at both 1440x900 and 360x800, check both interface languages, and record findings, fixes and fresh captures. Check scrolling, keyboard focus and motion in use. Run the locked build. Follow the [project testing policy](../../../AGENTS.md#测试范围) to select standalone and Hub frontend checks affected by the changes. Report commands, counts and results. Keep synthetic data and provider stubs in isolated tests. Publish only reviewed captures of the actual product.

The [six-stage plan](../../verafolio-design-system/spec.md) stopped before completion. UI-01 through UI-06 are superseded and do not gate #17 or #15. The workbench review is complete. Issue #15 tracks the remaining release work.

## Acceptance Criteria

- [x] Start fresh LocalVault and Hub installations empty. Ship no example lessons, programs, questions, conversations, model responses, progress, placeholder examples or demo URLs. Preserve existing user data. Populate learning, sources and history from real records only.
- [x] Match the reference home, learning and chat views. Update `DESIGN.md` and shared tokens for a default white canvas (`#FFFFFF`), sidebar (`#F9F9F8`), dividers (`#ECEBE6`) and hover state (`#F3F2EE`). Avoid nested borders. Offer dark mode. Default to `zh-CN` and offer `en-US` for the entire interface. Switching the interface language leaves user data, source material, questions, lesson text, generated results and the model output preference unchanged.
- [x] Show filenames or relative locations in the interface, errors, logs and public captures. Keep web URLs and learner-authored text intact. Never expose machine-specific absolute paths in product-generated text.
- [x] Keep the only profile entry in the left sidebar footer. Put clear history and delete current space in a secondary danger section. Show `+ 导入资料` and the file list in the source panel. Explain formats and privacy in the import dialog. Use the pen icon beside the reading title to toggle a single row of tools.
- [x] Label the study tabs `AI 解析与图解` / `AI Insights`, `掌握进度` / `Mastery` and `记忆与同步` / `Memory & Sync`. Remove `证据` and `Evidence` from interface copy. Fold the original citation under `查看原文出处 · 第 N 页`.
- [x] Preview outbound content and obtain consent before sending chat or analysis requests. Validate structured explanations and interactive diagrams. Cache analysis by space and unit or topic, sync it via `SyncEnvelope` and show `已缓存于本地`. Reopening a cached result makes no provider call. Offer explicit regeneration.
- [x] Preserve three desktop panes for study and three in-flow mobile segments with one column visible at a time. Keep controls in document flow with 44px touch targets, visible keyboard focus, safe-area spacing, reduced motion, readable contrast and text labels for status. Keep tutoring, ink, domain packs, memory, settings and sync reachable.
- [x] Apply the local `frontend-design` and `ui-ux-pro-max` skills, visually critique the running UI and address findings. Update the documentation with actual desktop and mobile screenshots. Use Seam 5 Playwright checks at `1440x900` and `360x800` to verify navigation, core workflows and access to existing features without weakening regression coverage.

## Answer

2026-12-24 · 工作台首次启动为空。打开学习空间后，桌面保留三栏，手机用两行导航切换单栏。答题区先显示题干与选项，批量答题卡在题目下方。个人入口只保留在侧栏底部。中文 [README](../../../README.md) 用“正方形的面积”串联[桌面批量作答](../../../docs/assets/v03/batch-1440.png)和[手机交卷回顾](../../../docs/assets/v03/result-360.png)。示例只在文档中提供。

- 在 `703e753` 的生产构建上核对 8 张画面，覆盖冷启动、粘贴资料、录题、桌面批量提交 `√,B?`、手机单题提交 `B?`、判题、补弱后独立作答新题及恢复计划。1440 × 900 桌面与 360 × 800 手机视口均未见答题区遮挡、横向溢出、触控目标过小、本机路径泄露或未经授权的外发。
- `pnpm --dir web build` 通过，Vite 提示部分产物较大。Chrome 定向检查及复测 6 项、移动导航差异用例 4 项通过。英文深色界面、项目文档导入和外发授权沿用[已有验收记录](../../v0.3-study-workbench/verification.md)。各批结果有重叠，不累加。
- `bc75fa4` 已包含 `96934e5`。文档作者核对了 78 个相对链接和锚点。三端交付仍由 #15 跟进。

## Comments

Reopened after the original review in `8f4478e`. The revised user instructions supersede the top-right avatar, seeded examples, former study tab labels and paper background. Integration through `0146b61` includes empty startup, chat, learning and source navigation.
