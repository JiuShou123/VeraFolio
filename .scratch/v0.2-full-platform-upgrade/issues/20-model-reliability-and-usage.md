# 20: Model Reliability, Context and Usage

**What to build:** Recover from provider and generation failures without mixing responses, dispatching incomplete calls or exposing learner data. Apply the [shared constraints](../spec.md). Consult DeepTutor's `services/llm/failover.py`, `FallbackChainEditor`, `loop_host`, `reasoning_recovery`, `tool_arg_guard`, `context_budget`, `context_builder`, `prompt_caching`, `disclosure` and `usage_ledger`.

**Blocked by:** 17: VeraFolio · 知隅 Workbench Redesign

**Status:** ready-for-agent

## Acceptance Criteria

- [ ] Settings let learners order a primary model and up to four backups. Escalate cooldowns from 60 to 300 to 900 seconds. Fail over only before the first output token. Never switch models once output starts. Check **OutboundConsent** for each provider before sending anything, including on retries and failover.
- [ ] Reject truncated tool calls before dispatch. Never use `json-repair` to turn partial arguments into writes. When response text is truncated, automatically continue on the same model with the provider's reasoning replay state intact.
- [ ] Distinguish reasoning that consumes `max_tokens` without producing a body, including DeepSeek responses. Support the `prompt`, `stop` and `increase_output_budget` recovery policies for this case.
- [ ] Validate tool arguments against JSON Schema with `tool_arg_guard` before dispatch. On missing arguments send one corrective message for a single self-correction round. Prevent execution if the corrected call remains invalid.
- [ ] Keep the system prompt and deferred tool declarations byte-stable for identical inputs. Insert prompt caching breakpoints. Provide nonblocking token estimates that work offline.
- [ ] Compact older history on a rolling basis and strip residual reasoning fragments, including unclosed `<think>` blocks, from the conversational context. Preserve provider-required replay state separately.
- [ ] Store numeric usage metrics only in local `usage.sqlite3` and client **LocalVault**, including token counts, cache hits, reasoning tokens, time to first token and duration. Never persist prompts, keys or response text in usage records.
- [ ] Exercise pre-token failure, midstream interruption, authorization boundaries, malformed calls, recovery limits, context compaction and usage privacy through the agreed seams with synthetic providers. Inspect actual bilingual desktop and mobile captures of configuration and recovery.
