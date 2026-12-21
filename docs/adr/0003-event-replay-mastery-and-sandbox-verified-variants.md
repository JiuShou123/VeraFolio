# Derive MasteryState by event replay and gate scored AI variants behind a Docker verification sandbox

A student can raise a **Dispute** (`R08`), resolve a **ConventionConflict** (`T05`), or practice inside a temporary **SprintOverlay** (`T06`), and LLMs frequently hallucinate pointer arithmetic or symbolic math when inventing new exam questions. Therefore:
1. **MasteryState** is never stored as a mutable counter or LLM-estimated percentage; it is deterministically derived by replaying ordered **Attempt**, **Dispute**, and **ActiveConvention** records through pure `LearningLedger` rules.
2. An AI-generated **VariantQuestion** only achieves `rule_verified` **VerificationStatus** (eligible to produce **MasteryEvidence**) after an accompanying Python/`SymPy` verification script executes inside a network-disabled (`--network=none`), resource-capped Docker container and confirms the answer key; otherwise it degrades to `unverified` practice-only status.

## Consequences

- Correcting a disputed answer key or switching **ActiveConvention** immediately produces consistent **MasteryState** across the **Space** via pure replay without compensating state migrations.
- When the model or Docker daemon is unavailable (`T07`), remediation seamlessly falls back to pre-verified items in the question pool or reports missing questions honestly without corrupting mastery history.
