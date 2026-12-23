# 06: SyncEnvelope HLC Event-Log Engine & FastAPI Sync Hub

**What to build:** Every workspace mutation inside **LocalVault** (creating or deleting a **Space**, adding/removing a **SourceDocument**, toggling **ExcludedPage**, recording an **Attempt**, filing a **Dispute**, choosing an **ActiveConvention**, saving ink strokes or study artifacts) is recorded as an immutable, Hybrid-Logical-Clock (`HLC`) ordered **SyncEnvelope** paired with `SHA-256` content-addressed file blobs. When two devices (for example, a Windows laptop and an Android tablet) edit the same **Space** offline and subsequently sync against a connected OpenMind FastAPI **SyncEndpoint**, both devices exchange only missing envelopes and missing file blobs, replay the merged event union deterministically, and converge to identical **MasteryState** and document sets without losing a single **Attempt**.

**Blocked by:** 01: LocalVault Standalone Storage & Cross-Language LearningLedger Parity, 04: Observable Multi-Format Ingestion, Embedded Figure Extraction & Single-File Recovery

**Status:** ready-for-agent

- [ ] Every **Space**-scoped state transition emits an idempotent **SyncEnvelope** (`event_id`, `space_id`, `hlc`, `device_id`, `entity_kind`, `op`, `payload`, `blob_hashes`) persisted in **LocalVault** (Seam 1 and Seam 2).
- [ ] Two simulated offline devices making concurrent mutations (Device A imports a document, excludes page 2, and records three **Attempt** entries; Device B records two **Attempt** entries and files a **Dispute**) converge to byte-identical **MasteryState**, **RemediationQueue**, and document state regardless of sync order, and re-running sync is idempotent (Seam 1).
- [ ] FastAPI Sync Hub exposes delta push/pull cursor endpoints and `SHA-256` content-addressed blob upload/download endpoints so identical PDFs or figures uploaded on multiple spaces/devices transfer only once (Seam 4).
- [ ] Deleting a **Space** emits a deletion tombstone envelope that cleanly purges the **Space** across synced peers upon convergence (`T08` cross-device parity).
