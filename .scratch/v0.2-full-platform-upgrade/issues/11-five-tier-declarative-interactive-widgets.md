# 11: Five-Tier Declarative InteractiveWidget Visualizers (SVG, Mermaid, Chart.js, GeoGebra & Sandboxed Interactive HTML)

**What to build:** Explanations, walkthrough cards, and **StudySummary** blocks can embed manipulable **InteractiveWidget** simulations across five validated tiers (`ADR-0006`): theme-aware `SVG` diagrams, `Mermaid` / `Mindmap` graphs, strict-JSON `Chart.js` quantitative plots, interactive `GeoGebra` geometry/calculus coordinate constructions, and null-origin sandboxed `Interactive HTML` micro-simulations (with draggable sliders, parameter toggles, a mandatory `Reset` button, and click-to-ask follow-up prompts via `postMessage`). Every payload passes deterministic pre-render validation before reaching the canvas, runs isolated from host credentials/storage, and never mutates **MasteryState**.

**Blocked by:** 02: Collapsible Corner Profile/Settings Hub, ReadinessMatrix, Main/Task Models & Dual-Axis i18n

**Status:** ready-for-agent

- [ ] Declarative visualizer registry validates all five **InteractiveWidget** payload formats prior to rendering: `SVG` enforces `viewBox`, `<title>`, and `<desc>` with theme-compatible CSS classes; `Mermaid`/`Mindmap` validates diagram headers; `Chart.js` accepts strict JSON only (zero executable JS functions); `GeoGebra` validates command count and numeric `x_min/x_max/y_min/y_max` bounds (Seam 1 / validator tests and Seam 5).
- [ ] `Interactive HTML` payloads must contain at least one interactive learner control (`<input>`, `<button>`, or `<select>`), an explicit `Reset` action, and accessible labels (`<label>` or `aria-label`), and render exclusively inside a null-origin `<iframe sandbox="allow-scripts">` (`connect-src 'none'`, zero parent DOM or storage access).
- [ ] Sandboxed widgets communicate with the workbench exclusively through versioned `postMessage` envelopes (`resize` for auto-height without internal scroll traps, and `prompt` so clicking an element inside a diagram pre-fills or triggers a grounded tutor follow-up).
- [ ] Invalid visual payloads trigger bounded Task-Model repair or render a clean diagnostic card without crashing the study view, verified across `1440x900` and `360x800` in Playwright (Seam 5).
