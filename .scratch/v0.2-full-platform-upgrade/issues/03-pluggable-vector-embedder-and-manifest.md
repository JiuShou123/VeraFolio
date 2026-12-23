# 03: Pluggable VectorStorePort & EmbedderPort, Versioned Index Fingerprints & WorkspaceManifest

**What to build:** A student can inspect and select their active vector backend (standalone local SQLite vector index, PostgreSQL `pgvector`, or an external Qdrant-compatible HTTP endpoint) and embedding provider (built-in zero-config local lexical-vector fallback or an external OpenAI-compatible Embedding API) from the Settings drawer. Uploaded documents index immediately out of the box even before any external API key is entered. Every index records its `(provider, model, dimension, endpoint)` fingerprint so switching embedding models marks affected **Space** indexes as `needs_reindex` and rebuilds non-destructively into a new version slot. Meanwhile, the tutor always receives an authoritative **WorkspaceManifest** inventory so questions about file counts or document presence are answered from ground-truth facts rather than guessed from top-k chunks.

**Blocked by:** 01: LocalVault Standalone Storage & Cross-Language LearningLedger Parity, 02: Collapsible Corner Profile/Settings Hub, ReadinessMatrix, Main/Task Models & Dual-Axis i18n

**Status:** ready-for-agent

- [ ] `VectorStorePort` supports local SQLite vector search (default standalone), PostgreSQL `pgvector` (hub mode), and Qdrant-compatible HTTP endpoints behind one retrieval contract that enforces **Space** isolation and **ExcludedPage** pre-filtering (`ADR-0004`, Seam 2).
- [ ] `EmbedderPort` defaults to a deterministic zero-config local lexical-vector fallback when no external Embedding API is configured, and switches cleanly to OpenAI-compatible Embedding endpoints when configured.
- [ ] Changing the active embedding model, dimension, or vector backend flags existing **Space** indexes as `needs_reindex` without breaking document reading or overwriting the prior working index until the versioned re-index job succeeds.
- [ ] **WorkspaceManifest** enumerates exact **SourceDocument** names, unit counts, parse status, and index health into tutor context so file-inventory questions return authoritative counts without retrieval hallucination (Seam 2 and Seam 4).
- [ ] A pure-function retrieval evaluation runner computes `Recall@k` and `MRR` over golden query-passage fixtures without requiring an LLM judge.
