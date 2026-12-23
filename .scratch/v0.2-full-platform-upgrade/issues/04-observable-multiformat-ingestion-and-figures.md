# 04: Observable Multi-Format Ingestion, Embedded Figure Extraction & Single-File Recovery

**What to build:** Importing study materials into a **Space** never feels unresponsive: dropping or selecting `.pdf`, `.docx`, `.pptx`, `.xlsx`, `.md`, `.epub`, or mindmap files (`.xmind`, `.mm`, `.opml`) renders a live per-file stage tracker (`reading -> parsing -> extracting figures -> chunking -> indexing -> ready`) displaying extracted unit, figure, and vector counts alongside one-click *"enter reading"* and *"start quiz"* actions. Each format preserves structured unit labels (`Page`, `Slide`, `Sheet`, `Chapter`, `Node`) as **Scope** selectors and exact **Citation** anchors, harvests embedded diagrams/figures by `SHA-256` hash for inline citation preview, and allows removing or retrying a single failed document without deleting or rebuilding the rest of the **Space**.

**Blocked by:** 01: LocalVault Standalone Storage & Cross-Language LearningLedger Parity, 03: Pluggable VectorStorePort & EmbedderPort, Versioned Index Fingerprints & WorkspaceManifest

**Status:** ready-for-agent

- [ ] Uploading one or multiple files displays real-time stage progression and completion counts (`units`, `figures`, `indexed chunks`) in normal document flow inside the Left Pane, with immediate jump buttons into reading or assessment (Seam 4 and Seam 5).
- [ ] `.pdf`, `.docx`, `.pptx`, `.xlsx`, `.md`, `.epub`, and mindmaps (`.xmind`, `.mm`, `.opml`) parse deterministically in both standalone **LocalVault** and FastAPI hub modes, preserving exact unit labels as **Citation** locators and mindmap branches as candidate **Topic** hierarchies (Seam 2).
- [ ] Embedded images/diagrams inside `.pdf`, `.docx`, and `.pptx` documents are extracted with `SHA-256` hashes and unit anchors so **Citation** drawers and explanations render the original textbook figure inline.
- [ ] Toggling **ExcludedPage** (or excluded slide/sheet/node units) immediately bars excluded units and their embedded figures from retrieval, **Citation**, and question generation (`T01` parity).
- [ ] A corrupted or unsupported file transitions to an explicit `failed` state with an actionable reason and can be individually removed or retried while leaving sibling **SourceDocument** entries and indexes intact.
