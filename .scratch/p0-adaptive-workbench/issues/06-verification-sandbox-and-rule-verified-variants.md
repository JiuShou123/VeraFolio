# 06: VerificationSandbox & Rule-Verified VariantQuestion Pipeline

**What to build:** When a student needs an unseen **VariantQuestion** on a weak **Topic** beyond the curated pool, candidate AI-generated variants accompanied by a Python/`SymPy` verification script are checked inside a network-disabled, resource-capped Docker verification sandbox (`ADR-0003`): only candidates whose deterministic execution confirms the declared answer key promote to `rule_verified` **VerificationStatus** (eligible for scoring and **MasteryEvidence**), while unscripted, failing, or timed-out candidates remain `unverified` practice-only exercises labeled clearly so they never alter **MasteryState**.

**Blocked by:** 03: Offline Remediation Loop, TwoStepHint & Time-Boxed SprintOverlay

**Status:** ready-for-agent

- [ ] `VerificationSandbox` satisfies a clean two-adapter port (`DockerSandboxAdapter` enforcing `--network=none`, read-only root filesystem, CPU/memory limits, and execution timeout; plus a deterministic local adapter for fast unit tests) (`ADR-0003`, Seam 3).
- [ ] A candidate **VariantQuestion** whose verification script deterministically reproduces its declared answer key promotes to `rule_verified` **VerificationStatus**, displays its provenance clearly (never impersonating past real-exam questions), and can yield **MasteryEvidence** (`5.3`).
- [ ] A candidate **VariantQuestion** whose script fails, mismatches the key, times out, attempts forbidden I/O/network access, or is absent remains `unverified`: students may view it for practice reference, and submitting it never modifies **MasteryState** or **IndependentRetestPassRate** (`4.1`, `5.3`, `R06`), verified through Seam 3 and Seam 4.
