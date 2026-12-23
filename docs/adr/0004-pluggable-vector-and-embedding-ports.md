# Decouple vector indexing and embeddings behind selectable ports with a local fallback

Students want explicit visibility into which vector store and embedding model power their workspace, the freedom to switch vector backends (for example, PostgreSQL `pgvector`, a local SQLite-backed index, or an external Qdrant-compatible service) and embedding APIs from the UI, and immediate document search even before configuring external API keys. We therefore keep relational storage (`LocalVault` on standalone clients and PostgreSQL in server-backed mode) as the single source of truth for **Space** boundaries, **SourceDocument** pages, **ExcludedPage** sets, and **Attempt** ledgers, while extracting `VectorStorePort` and `EmbedderPort` inside `KnowledgeVault` with a deterministic local lexical-vector fallback enabled by default.

## Considered Options

- **Hardcode `pgvector` and require an external embedding API before import**: Leaves PDF ingestion appearing unresponsive or unindexed when no external embedding key is configured, and prevents users from selecting alternative vector middleware.
- **Move all document and ledger records into the user-selected vector database**: Breaks transactional cascade cleanup (`T08`), relational **Attempt** replay, and **ExcludedPage** consistency across heterogeneous vector stores.

## Consequences

- Every `VectorStorePort` adapter must accept mandatory `space_id` and active unit IDs (pre-filtered against `ExcludedPage` in relational storage) and support deterministic per-space purge.
- Every published index records an embedding fingerprint `(provider, model, dimension, endpoint)`. Changing the active embedding model or vector backend writes into a new versioned index slot and marks the **Space** as `needs_reindex` while keeping raw files readable, rather than silently mixing incompatible vector dimensions.
