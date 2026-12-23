# Run Web, Windows, and Android clients standalone via LocalVault and synchronize via append-only SyncEnvelopes

In `v0.1.0`, the Windows and Android Tauri apps were static SPA shells that required a live FastAPI and PostgreSQL server for every action beyond draft caching, preventing standalone study on tablets or disconnected laptops and leaving no multi-device sync path. We therefore embed a local-first `LocalVault` inside all three clients (native SQLite via Tauri on Windows and Android; OPFS-backed `wa-sqlite` on Web) alongside a pure TypeScript `LearningLedger` replay engine, local multi-format document parsers, and direct BYOK LLM/Embedding API calls. Cross-device sync exchanges immutable, HLC-ordered **SyncEnvelope** event logs plus `SHA-256` content-addressed file blobs across pluggable **SyncEndpoint** adapters (self-hosted FastAPI Sync Hub or serverless WebDAV/S3), while the Python FastAPI + PostgreSQL + Docker stack serves as an optional sync hub and heavy-compute sidecar.

## Considered Options

- **Bundle Python and a local server inside the desktop installer (Electron/sidecar model)**: Works only on desktop at the cost of a multi-hundred-megabyte installer, still leaves Android unable to run standalone, and forces manual file-copy migration instead of incremental multi-device sync.
- **Keep clients server-dependent and require a cloud-hosted backend**: Blocks offline tablet study, raises hosting cost for individual students, and creates single-point network latency on routine reading and practice.

## Consequences

- `LearningLedger` rules must stay small, pure, and behaviorally identical between TypeScript (`LocalVault`) and Python (`FastAPI`), guarded by a shared golden JSON fixture suite.
- Offline edits on Windows and Android merge deterministically by set union of idempotent `event_id` records and pure replay, avoiding SQLite file-level merge conflicts or lost **Attempt** history.
- Capabilities that require host containers (such as Docker `--network=none` code/SymPy `rule_verified` verification or heavy server OCR) degrade cleanly to local practice/fallback status in **ReadinessMatrix** when running standalone, and activate automatically whenever a FastAPI compute hub is connected.
