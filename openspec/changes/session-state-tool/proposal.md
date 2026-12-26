# Proposal

## Why

When the user corrects the agent for doing something wrong, the agent often appears unaware of what it just did. The agent's context only contains the effective context window (a summary plus a recent tail of messages), which is lossy by design. The full transcript of the agent's actual tool calls, edits, and commits IS persisted in the checkpointer, but the agent has no tool to read it. When corrected, the agent falls back to re-deriving the situation from present state rather than recalling what it actually did, which reads as feigned ignorance.

## What Changes

- Add a `state` action to the `session` domain tool (`src/tools/session/index.js`) that reads the agent's persisted message history and effective context window from the checkpointer.
- Add a `threadId` field to the session tool schema (optional, defaults to current thread).
- Implement `stateImpl` in a new `src/tools/session/state.js` that calls `agent.getState(config)` to read `state.values.messages` (full history) and `getEffectiveMessages(state.values)` (effective window).
- Thread the agent instance (and/or checkpointer) into `buildToolConfig()` runtime options in `src/tools/index.js` so `stateImpl` can access it, and wire the `thread_id` from the current runnable config.
- Add unit tests for the new action.

## Capabilities

### New Capabilities

- `session-state-tool`: The `session` tool's `state` action, which retrieves the agent's persisted message history and effective context window from the checkpointer so the agent can recall its own prior actions.

### Modified Capabilities

- None. This introduces a new action on the existing `session` tool; the existing `session-search-tool` spec covers the search/reflection actions and is unchanged.

## Impact

- **Code**: `src/tools/session/index.js`, new `src/tools/session/state.js`, `src/tools/index.js` (runtime options), `src/agent/effectiveMessages.js` (reused).
- **Tests**: `tests/unit/tools/session/state.test.js`.
- **No breaking changes.**

## Non-goals

- A structured action log that records tool calls/edits/commits as they happen. That is a larger change and is explicitly out of scope; the `state` action against the existing checkpointer is the minimal first step.
