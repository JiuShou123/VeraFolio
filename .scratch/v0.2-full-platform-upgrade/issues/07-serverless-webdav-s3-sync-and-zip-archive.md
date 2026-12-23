# 07: Serverless WebDAV / S3 SyncEndpoint & Verified .openmind.zip Workspace Archive

**What to build:** Students who do not run a public server can synchronize Windows, Android, and Web directly through a standard WebDAV service (such as Jianguoyun, Nextcloud, or Alist) or an S3-compatible bucket (such as Cloudflare R2 or MinIO): configuring the **SyncEndpoint** in Settings probes read/write access and exchanges per-device **SyncEnvelope** segments and `SHA-256` blobs directly into each device's **LocalVault** without requiring any server URL at app startup. In addition, students can export and import a verified `.openmind.zip` archive for offline backup or migration, with integrity checksums and automatic stripping of plaintext API keys and sync credentials.

**Blocked by:** 02: Collapsible Corner Profile/Settings Hub, ReadinessMatrix, Main/Task Models & Dual-Axis i18n, 06: SyncEnvelope HLC Event-Log Engine & FastAPI Sync Hub

**Status:** resolved

**Later decision:** [#22](22-verafolio-project-migration.md) supersedes the original export name. Keep this format readable and use `.verafolio.zip` for new backups.

- [x] `WebDavS3SyncAdapter` implements the same `SyncTransportPort` as `FastApiSyncAdapter`, writing append-only per-device **SyncEnvelope** segments and `blobs/<sha256>` objects without relying on custom server-side code or file locking (Seam 2 and Seam 4).
- [x] On Android, Windows, and Web, a student starting in standalone mode with no server URL can configure a WebDAV or S3 **SyncEndpoint**, run probe-before-save verification, trigger one-tap or automatic sync, and see clear sync badges (`本地独立`, `已同步`, `待同步`, or retryable failure) in the header and Settings drawer (Seam 5).
- [x] Concurrent offline edits from two independent browser/client contexts syncing through a local WebDAV/S3 test server converge identically with zero data loss or duplicate **Attempt** counting (Seam 4 and Seam 5).
- [x] Exporting `.openmind.zip` bundles selected **Space** manifests, **SyncEnvelope** history, and `SHA-256`-verified blobs while strictly omitting all provider API keys, OAuth tokens, and WebDAV/S3 credentials; importing into a fresh **LocalVault** validates checksums before committing and refuses destructive overwrite on ID collision unless confirmed.
