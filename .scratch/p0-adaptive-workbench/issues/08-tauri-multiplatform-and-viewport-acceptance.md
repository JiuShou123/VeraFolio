# 08: Tauri v2 Windows & Android Packaging & Dual-Viewport Quality Acceptance

**What to build:** Package the shared static `WorkbenchUI` SPA into `Tauri v2` desktop (Windows) and mobile (Android) shells (`ADR-0001`) with a clean backend `Server URL` + optional `ACCESS_TOKEN` setup and connectivity self-check, explicit *"尚未保存"* offline/storage-error retry banner, full keyboard quiz navigation, horizontal math scrolling, and automated Playwright dual-viewport (`1440px` desktop and `360px` mobile) quality acceptance.

**Blocked by:** 07: LangGraph Stateful TutorWorkflow, SSE Streaming, OutboundConsent & Golden Eval Suite

**Status:** resolved

- [x] Client connection settings allow configuring and health-checking the self-hosted FastAPI `Server URL` and optional `ACCESS_TOKEN` across Web, Windows (`Tauri v2`), and Android (`Tauri v2`) (`ADR-0001`).
- [x] Simulated backend storage failure surfaces an explicit *"尚未保存"* status while preserving current user input in IndexedDB for one-click retry (`7.2`).
- [x] Playwright E2E suite passes at both `1440px` wide desktop and `360px` narrow mobile viewports: long options/formulas never overlap action buttons, wide formulas scroll horizontally inside their own container, every status pairs text with visual styling, keyboard navigation completes selection and batch submission, and at least 48 of 50 consecutive local selections/page turns render visible feedback under `200ms` (`7.2`, Seam 5).
- [x] `Tauri v2` desktop and Android project configurations build cleanly against the static SPA bundle (or provide an interactive `/wizard` setup script if host Rust/Android SDK toolchains are not yet installed).

## Comments

- At `4c8bfb2`, all 255 backend tests passed, including the 11 T01–T08 golden cases, which also passed in a separate run. TypeScript and the Vite production build passed.
- Chrome passed 71/71 tests at each viewport, including the fix that keeps practice submission disabled while saving a choice. All 50 selections per viewport showed feedback within 200 ms. Maximum latency was 42.2 ms at 1440 × 900 and 36.3 ms at 360 × 800.
- Native builds used `fba32dc`. The Windows x64 NSIS installer built and the packaged app passed connection, streaming and restart checks. The Android debug APK passed signature verification and includes arm64-v8a, armeabi-v7a, x86 and x86_64. These checks excluded the Windows install and uninstall flows and Android device testing.
