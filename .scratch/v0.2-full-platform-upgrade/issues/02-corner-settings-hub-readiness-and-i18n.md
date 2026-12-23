# 02: Collapsible Corner Profile/Settings Hub, ReadinessMatrix, Main/Task Models & Dual-Axis i18n

**What to build:** Compact circular avatar/icon triggers in both the bottom-left sidebar footer and the top-right header stay unobtrusive during study and expand on click into a unified Profile, Settings, Middleware, Sync, Memory, and About drawer. Inside this drawer, the student can edit local profile details, inspect a live **ReadinessMatrix** classifying every capability as ready, running on local fallback, or blocked, configure reusable Provider credentials, assign separate Main and fast Task models, run probe-before-save connectivity checks (supporting direct client BYOK OpenAI-compatible calls when standalone as well as hub-managed providers), and switch UI language (`zh-CN` / `en-US`) independently of Model Output Language.

**Blocked by:** 01: LocalVault Standalone Storage & Cross-Language LearningLedger Parity

**Status:** ready-for-agent

- [ ] Both the bottom-left sidebar footer and the top-right header display compact avatar/icon-only triggers at rest (`>= 44px` touch target on `360px` mobile) and open the unified Profile/Settings/Middleware/About drawer on click or keyboard activation (`aria-expanded`, Escape to close, focus restoration).
- [ ] **ReadinessMatrix** clearly labels each capability (reading & parsing, vector search, AI tutoring, vision extraction, sandbox verification, cross-device sync) with explicit text-and-color status badges (`ready`, `local_fallback`, or `blocked`) and actionable setup guidance.
- [ ] Provider credentials can be saved once and reused across Main Model, lightweight Task Model (used for background naming, card formatting, and repair), and Embedding configurations, with probe-before-save validation preventing accidental switches to unreachable endpoints.
- [ ] Standalone clients can invoke configured OpenAI-compatible Main/Task models directly after **OutboundConsent** confirmation for the active **Space**, without requiring a Python backend server.
- [ ] Switching UI language between Simplified Chinese (`zh-CN`) and English (`en-US`) updates workbench chrome immediately while preserving the independently chosen Model Output Language across reloads, verified at Seam 4 and Seam 5 (`1440x900` and `360x800`).
