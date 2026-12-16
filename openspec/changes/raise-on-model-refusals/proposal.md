# Proposal

## Why

A model refusal (content filter, refusal stop reason) currently ends an agent run as if it completed successfully, producing plausible-looking but empty or degraded output with no signal to the caller. This is a robustness gap: the harness should distinguish a genuine completion from a refusal so the orchestrator can retry, escalate, or report the failure. This mirrors deepagentsjs 1.16.4, which raises `ModelRefusalError` by default and reports subagent refusals as their `task` result.

## What Changes

- Add a domain-specific `ModelRefusalError` class (extending `Error`, per AGENTS.md §3.3) in the provider layer.
- Add a provider-agnostic refusal detection helper that recognizes `stop_reason`/`finish_reason` of `content_filter` or `refusal`, and a refusal payload.
- In the stream consumer (`src/stream/consume.js`), raise `ModelRefusalError` when the orchestrator's message turn ends on a refusal instead of ending the run cleanly.
- For subagents, surface a refusal as the subagent's task result so the orchestrator continues.
- Log refusals at structured JSON level (no PII) via the existing logger.

## Capabilities

### New Capabilities
- `model-refusal`: Detecting and surfacing model refusals — raising `ModelRefusalError` for the orchestrator and reporting subagent refusals as task results.

### Modified Capabilities
- (none)

## Non-goals

- Retrying or escalating refusals automatically (caller's responsibility).
- Changing refusal handling for transport/API errors (those remain distinct).
- Adding a generic error hierarchy beyond `ModelRefusalError`.

## Impact

- `src/provider/refusal.js` (new): `ModelRefusalError` class + `detectRefusal` helper.
- `src/stream/consume.js`: raise `ModelRefusalError` on orchestrator refusal; surface subagent refusal as task result.
- `src/agent/deepAgents.js` / `index.js`: review wiring so the error propagates and subagent refusals are surfaced.
- `tests/unit/provider/refusal.test.js` (new) and stream-consumer refusal tests.
