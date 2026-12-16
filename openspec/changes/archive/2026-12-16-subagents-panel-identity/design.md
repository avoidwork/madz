# Design

## Context

See proposal.md - Why. The `/subagents` panel currently renders each subagent block with a generic "Subagent" header and no task context. The stream already carries the identity: the orchestrator's `task` tool emits an `on_tool_start` event (mode `tools`) with input `{ description, subagent_type }`, and the subagent's stream runs under namespace `["tools:<call_id>"]`. `consumeStream` in `src/stream/consume.js` already extracts the namespace id via the `subagentId(namespace)` helper.

## Goals / Non-Goals

**Goals:**
- Plumb the subagent identity (`subagentType`, `description`) from the `task` tool's `on_tool_start` event into each emitted `subagent_*` event.
- Persist identity, status, and `startedAt` in the subagent store.
- Render identity, description, live status, tool-call detail, and elapsed time in the panel.

**Non-Goals:**
- No change to the `task` tool or the deepagents library.
- No change to non-subagent event emission or the orchestrator's own stream handling.
- No change to async subagent notification handling.

## Decisions

### Identity is resolved by namespace id at emission time
The identity map is keyed by the task tool call id, which equals the subagent's namespace id (`tools:<call_id>`). When emitting any `subagent_*` event, `subagentId(namespace)` resolves the id and the map is looked up. This keeps the plumbing local to `consumeStream` and avoids threading identity through every event construction site.

**Alternative considered:** Attaching identity to the namespace object itself. Rejected because the namespace is a plain array and mutating it would leak into other consumers.

### Identity is recorded only for the `task` tool
The map is populated only when an `on_tool_start` event carries a `task` tool name (or an input with `subagent_type`). Non-`task` tool starts do not pollute the map. Subagents not launched via `task` (e.g. async) simply omit identity.

### Status transitions are driven by completion events
The store transitions `status` from `running` to `done`/`error` as completion events arrive. `startedAt` is set once on the first event for an entry. Transitions are idempotent.

### Elapsed time is derived from `startedAt`
The panel computes elapsed time from `startedAt`, robust to a missing timestamp (renders nothing or a placeholder when absent).

## Risks / Trade-offs

- [Identity may be absent for subagents not launched via `task`] → Attach identity only when known; the panel falls back to a generic header.
- [Status transition may be ambiguous for concurrent subagents] → Key status by namespace id, so each subagent's status is tracked independently.
- [Elapsed time requires a live clock] → Compute from `startedAt` at render time; no timers needed in the store.

## Migration Plan

No migration. This is a purely additive enhancement to the stream consumer, store, and panel.

## Open Questions

None.
