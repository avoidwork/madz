# Design

## Context

See proposal.md - Why. The stream consumer `src/stream/consume.js` `drainStream` already inspects `msg.response_metadata.finish_reason` (lines 242-243) to end a message turn. Today a refusal finish reason ends the turn cleanly, so a refused model response is indistinguishable from a genuine completion. The provider layer (`src/provider/`) has no refusal handling.

## Goals / Non-Goals

**Goals:**
- Centralize provider-agnostic refusal detection in `src/provider/`.
- Raise `ModelRefusalError` for the orchestrator path; surface subagent refusals as task results.
- Log refusals at structured JSON level with no PII.

**Non-Goals:**
- Automatic retry or escalation of refusals.
- Distinguishing transport/API errors from refusals beyond the dedicated error type.
- A broader error hierarchy.

## Decisions

- **Detection lives in `src/provider/refusal.js`.** A `detectRefusal(msg)` helper reads `response_metadata.finish_reason`/`stop_reason` for `content_filter`/`refusal` and a refusal payload (`msg.refusal` or a content block with `type: "refusal"`). Centralizing here keeps detection provider-agnostic and reusable by the stream consumer and orchestrator. Alternative considered: duplicating detection per provider — rejected as DRY violation.
- **`ModelRefusalError` extends `Error`** (AGENTS.md §3.3), carrying the reason and provider/model context as structured fields. Alternative: generic `Error` — rejected because callers need to distinguish refusals from transport/API errors.
- **Orchestrator refusal throws; subagent refusal is a task result.** The orchestrator is the top-level run, so a refusal there is fatal and must propagate to the caller. A subagent refusal is non-fatal — the orchestrator continues, so it is surfaced as the subagent's task result. This mirrors deepagentsjs 1.16.4.
- **Integration point is `src/stream/consume.js`.** The existing `finish_reason` handling is the natural place to detect a refusal and raise/surface it. Alternative: patching the model `invoke` — rejected because `bindTools()` orphans instance patches (see `src/provider/openai.js` notes).
- **Logging via `src/shared/logger.js`.** Refusals are logged with the structured logger (PII-redacted). No `console.log` (AGENTS.md §1.1).

## Risks / Trade-offs

- [Raising inside the stream consumer may abort a partially-streamed turn] → The refusal is detected at the message-end boundary, after the turn's chunks have been consumed; the thrown error propagates to the caller via `consumeStream`'s rejection.
- [Subagent refusal detection must not interfere with the loop-detector lifecycle] → The subagent path releases detector state via the existing `endSubagentMessage` before surfacing the refusal.
- [Detection must not throw on malformed messages] → `detectRefusal` is defensive and returns falsy on messages without `response_metadata` or a refusal payload.
