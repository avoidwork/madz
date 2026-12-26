# Proposal

## Why

When the user corrects the agent for doing something wrong, the agent often appears unaware of what it just did. The agent's context only contains the *effective* context window (a summary plus a recent tail of messages), which is lossy by design. The full transcript of the agent's actual tool calls, edits, and commits IS persisted in the checkpointer, but the agent has no tool to read it. When corrected, the agent falls back to re-deriving the situation from present state rather than recalling what it actually did, which reads as feigned ignorance.

## What Changes

- Add a `state` action to the `session` domain tool that reads the current thread's persisted state from the checkpointer.
- The action returns the full, uncompacted message history (`state.values.messages`) and the effective context window (`getEffectiveMessages(state.values)`).
- Accept an optional `thread_id` (defaulting to the current thread).
- Thread the `checkpointer` into the tool runtime options so the action can read persisted state.

## Capabilities

### New Capabilities
- `session-state-tool`: The `session` domain tool's `state` action, which reads a thread's persisted message history and effective context window from the checkpointer so the agent can recall its own prior actions.

### Modified Capabilities
<!-- No existing spec-level behavior changes. -->

## Impact

- `src/tools/session/index.js` — add `state` to `SESSION_ACTIONS` and the `sessionSchema` action enum.
- `src/tools/session/state.js` — new file exporting `stateImpl(input, options)`.
- `src/tools/index.js` — thread `checkpointer` into `buildToolConfig()` runtime options and register it in `CONSUMED_RUNTIME_OPTION_KEYS`.
- `src/agent/effectiveMessages.js` — `getEffectiveMessages(values)` used to compute the effective window.
- `tests/unit/tools/session/state.test.js` — new unit tests.

## Non-goals

- Not modifying the existing `search`/`reflection` actions or their markdown-file data source.
- Not building a structured action log or a durable record of tool calls/edits/commits (a larger change; the `state` action against the existing checkpointer is the minimal first step).
- Not changing the summarization/compaction behavior.
