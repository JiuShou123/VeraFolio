# 08: Tauri v2 Windows & Android Packaging & Dual-Viewport Quality Acceptance

**What to build:** Package the shared static `WorkbenchUI` SPA into `Tauri v2` desktop (Windows) and mobile (Android) shells (`ADR-0001`) with a clean backend `Server URL` + optional `ACCESS_TOKEN` setup and connectivity self-check, explicit *"尚未保存"* offline/storage-error retry banner, full keyboard quiz navigation, horizontal math scrolling, and automated Playwright dual-viewport (`1440px` desktop and `360px` mobile) quality acceptance.

**Blocked by:** 07: LangGraph Stateful TutorWorkflow, SSE Streaming, OutboundConsent & Golden Eval Suite

**Status:** ready-for-agent

- [ ] Client connection settings allow configuring and health-checking the self-hosted FastAPI `Server URL` and optional `ACCESS_TOKEN` across Web, Windows (`Tauri v2`), and Android (`Tauri v2`) (`ADR-0001`).
- [ ] Simulated backend storage failure surfaces an explicit *"尚未保存"* status while preserving current user input in IndexedDB for one-click retry (`7.2`).
- [ ] Playwright E2E suite passes at both `1440px` wide desktop and `360px` narrow mobile viewports: long options/formulas never overlap action buttons, wide formulas scroll horizontally inside their own container, every status pairs text with visual styling, keyboard navigation completes selection and batch submission, and at least 48 of 50 consecutive local selections/page turns render visible feedback under `200ms` (`7.2`, Seam 5).
- [ ] `Tauri v2` desktop and Android project configurations build cleanly against the static SPA bundle (or provide an interactive `/wizard` setup script if host Rust/Android SDK toolchains are not yet installed).
