# Build a SQL-native PostgreSQL Hybrid RAG module instead of using LlamaIndex

OpenMind requires hard domain guarantees during retrieval: strict **Space** isolation with cascade deletion (`T08`), hard pre-filtering of **ExcludedPage** numbers (`T01`), exact PDF page **Citation** spans, **ConventionConflict** comparison (`T05`), and strong recall on mixed Chinese prose and technical identifiers (`rear`, `(rear - front + N) mod N`, `B+树`). We chose a single deep `KnowledgeVault` module executing SQL-native Reciprocal Rank Fusion (RRF) over `pgvector` (`1024`-dim HNSW) and `jieba`-segmented PostgreSQL `tsvector('simple')` GIN indexes inside stock `pgvector/pgvector:pg17`, rather than `LlamaIndex`.

## Considered Options

- **LlamaIndex abstraction stack**: Introduces deep wrapper chains that obscure transactional cascade cleanup, complicate single-query RRF + hard page exclusion predicates, and add heavy dependency churn for logic expressible in one parameterized SQL query.
- **Custom PostgreSQL C extensions (`pg_jieba` / `zhparser`)**: Requires custom Docker builds and breaks portability to managed cloud PostgreSQL services.

## Consequences

- Any embedding provider configured via `.env` must output `1024`-dimensional vectors (natively supported by `BAAI/bge-m3`, Qwen `text-embedding-v3`, Zhipu `embedding-3`, and OpenAI `text-embedding-3-*` Matryoshka dimensions).
- Chinese and symbol tokenization runs deterministically in Python via `jieba` with a domain dictionary at index and query time.
