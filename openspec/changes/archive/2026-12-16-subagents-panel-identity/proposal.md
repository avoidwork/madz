# Proposal

## Why

The `/subagents` panel currently renders each subagent block with a generic "Subagent" header and no task context, so a user watching a multi-agent turn cannot tell which agent type is running, what task it was delegated, or how far along it is. The stream already carries this identity — the orchestrator's `task` tool emits an `on_tool_start` event with `{ description, subagent_type }`, and the subagent's stream runs under the `tools:<call_id>` namespace — but the panel discards it.

## What Changes

- `src/stream/consume.js` builds a tool-call-id → `{ subagentType, description }` map from `on_tool_start` events (mode `tools`) and attaches `subagentType`/`description` to each emitted `subagent_*` event by resolving the namespace id.
- `src/tui/subagentStore.js` persists `subagentType`, `description`, `status`, and `startedAt` per entry, and transitions status (`running` → `done`/`error`) as events arrive.
- `src/tui/subagentsPanel.js` renders the real agent type as the header, the task description, a live status indicator, an expandable tool-call detail (input/output), and elapsed time.
- Unit tests added for the identity map, status transitions, and panel rendering.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `tui-subagents-panel`: The SUBAGENTS panel SHALL identify each subagent block by its real agent type and render the task description, live status, tool-call detail, and elapsed time.

## Impact

- `src/stream/consume.js` — identity plumbing in the stream consumer.
- `src/tui/subagentStore.js` — store persists identity and status.
- `src/tui/subagentsPanel.js` — panel renders identity, description, status, tool detail, elapsed time.
- `tests/unit/stream/consume.test.js`, `tests/unit/tui/subagentStore.test.js`, `tests/unit/tui/subagentsPanel.test.js` — new unit tests.

## Non-goals

- No change to the `task` tool itself or the deepagents library.
- No change to non-subagent event emission or the orchestrator's own stream handling.
- No change to async subagent notification handling.
