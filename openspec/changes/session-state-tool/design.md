# Design

## Context

See proposal.md - Why. The `session` domain tool (`src/tools/session/index.js`) currently dispatches on an `action` enum (`search`, `reflection`) via `sessionImpl()`. The agent's full message history is persisted in the checkpointer but is not readable by the agent itself. The effective context window is computed by `getEffectiveMessages()` in `src/agent/effectiveMessages.js`.

## Goals / Non-Goals

- **Goals**: Add a `state` action to the `session` tool that reads the full message history and effective context window from the checkpointer. Thread the agent/checkpointer into the tool's runtime options.
- **Non-Goals**: A structured action log that records tool calls/edits/commits as they happen. That is a larger change and is out of scope.

## Decisions

### Decision 1: Read from the checkpointer, not session markdown files

The existing `search`/`reflection` actions read from `memory/sessions/` markdown files. The `state` action reads from the checkpointer via `agent.getState(config)`, which returns `state.values.messages` (the full, uncompacted history) and `state.values._summarizationEvent`.

- **Alternative considered**: Reading session markdown files. Rejected because those are the lossy, rendered transcripts, not the authoritative persisted state. The checkpointer holds the full history.

### Decision 2: Return both full history and effective window

The `state` action returns both `messages` (full history) and `effectiveMessages` (the window the model sees via `getEffectiveMessages`). The full history is the useful view for "what did I actually do"; the effective window is what the agent already has.

- **Alternative considered**: Returning only the full history. Rejected because the effective window is useful for understanding what the model currently sees, and it is cheap to compute.

### Decision 3: Thread the agent into buildToolConfig runtime options

`buildToolConfig()` in `src/tools/index.js` creates tools with runtime options captured in a closure. The agent instance (or checkpointer) is threaded into `runtimeOptions` so `stateImpl` can call `agent.getState()`. The `thread_id` is wired from the current runnable config.

- **Alternative considered**: Having `stateImpl` construct its own checkpointer. Rejected because the agent instance already holds the checkpointer and runnable config; re-constructing would duplicate state and miss the current thread.

## Risks / Trade-offs

- [Agent instance not available in all tool contexts] → `stateImpl` returns a structured failure object with `ok: false` and an `error` message when the agent is absent.
- [Thread id absent] → Default to the current thread; if none, return an empty result gracefully.
- [Full history could be large] → The action returns the full history; consumers can limit as needed. No truncation in the first version to avoid losing information.
- [Checkpointer in memory mode vs sqlite] → `agent.getState` works regardless of checkpointer mode; no special handling needed.

## Migration Plan

No migration. This is a new action on an existing tool. The change is additive and non-breaking.

## Open Questions

None.
