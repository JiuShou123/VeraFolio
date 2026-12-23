# 12: Deterministic Sandbox ExecutionTraceDiagram Code-to-Image Visualizer

**What to build:** A student studying data structures and algorithms (such as singly/doubly linked lists, circular queues, stacks, binary/AVL/B+ trees, or adjacency graphs) can run or select C, C++, or Python code on concrete inputs to inspect a deterministic **ExecutionTraceDiagram** (`ADR-0006`). Rather than guessing pointer positions with an LLM, `VerificationSandbox` (`--network=none`) executes instrumented code under strict CPU, memory, and step caps to emit real step-by-step stack, array, and heap-pointer frames. The student steps forward, backward, or resets (`|<`, `<`, `Step k/N`, `>`, `>|`) while watching highlighted source lines and pointer transitions, and can optionally sketch predicted next-step pointer arrows with a stylus before advancing.

**Blocked by:** 01: LocalVault Standalone Storage & Cross-Language LearningLedger Parity, 08: Stylus Digital Ink (InkLayer Passage Markup & Scratchpad Step Diagnosis), 11: Five-Tier Declarative InteractiveWidget Visualizers (SVG, Mermaid, Chart.js, GeoGebra & Sandboxed Interactive HTML)

**Status:** ready-for-agent

- [ ] `VerificationSandbox` (`Seam 3`) executes bounded Python and C/C++ data-structure snippets (`--network=none`, timeout and max-step capped, cycle-safe pointer serialization) and outputs normalized `{step, line, event, stack_vars, array_slots, heap_nodes, pointer_edges}` trace JSON.
- [ ] Standalone offline clients render bundled/cached trace fixtures and pure client-side Python-subset/JS trace runs out of the box, while **ReadinessMatrix** clearly indicates whether a connected FastAPI Docker hub is available for arbitrary native C/C++ compilation.
- [ ] The client **ExecutionTraceDiagram** renderer lays out arrays, linked lists (including cycles and doubly-linked `prev`/`next`), trees (binary, AVL balance factors, B+ leaf links), stacks, and graphs with highlighted changed pointers on each step and full keyboard/touch stepper controls (`|<`, `<`, `>`, `>|`) in normal document flow (Seam 5).
- [ ] Enabling *"预测下一步指针"* lets the student draw or select the expected pointer target on the diagram with stylus/pointer before stepping forward and highlights mismatches against the deterministic next frame without altering **MasteryState** (Seam 5).
