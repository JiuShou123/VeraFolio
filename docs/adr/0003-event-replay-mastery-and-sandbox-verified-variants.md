# Derive MasteryState by event replay and gate scored AI variants behind a Docker verification sandbox

A student can raise a **Dispute** (`R08`), resolve a **ConventionConflict** (`T05`), or practice inside a temporary **SprintOverlay** (`T06`). In addition, LLMs often miscalculate pointer arithmetic or symbolic math when generating new questions. We therefore enforce two rules:

1. **MasteryState** is never stored as a mutable counter or an LLM-estimated percentage. Pure `LearningLedger` rules derive it deterministically by replaying ordered **Attempt**, **Dispute**, and **ActiveConvention** records.
2. An AI-generated **VariantQuestion** reaches `rule_verified` **VerificationStatus** (eligible to produce **MasteryEvidence**) only after a Python/`SymPy` verification script confirms the answer key inside a network-disabled (`--network=none`), resource-capped Docker container. Candidates without a passing script degrade to `unverified` practice-only status.

## Consequences

- Correcting a disputed answer key or switching **ActiveConvention** produces consistent **MasteryState** across the **Space** via pure replay, without compensating state migrations.
- When the external model or Docker daemon is unavailable (`T07`), remediation falls back to pre-verified items in the question pool or reports missing questions directly without corrupting mastery history.
