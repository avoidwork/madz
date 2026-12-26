# Design

## Context

See proposal.md - Why. The `session` domain tool (`src/tools/session/index.js`) dispatches on an `action` enum (`search`, `reflection`) via `sessionImpl()`. The existing actions read from `memory/sessions/` markdown files. The new `state` action reads from the checkpointer instead — a different data source.

The full, uncompacted history is persisted in the checkpointer. deepagents' summarization middleware never rewrites `state.messages`; it records a `_summarizationEvent` (`{ cutoffIndex, summaryMessage }`) and rebuilds the effective window on every model call as `[summaryMessage, ...messages.slice(cutoffIndex)]`. `getEffectiveMessages(values)` (`src/agent/effectiveMessages.js:14`) computes that window.

## Goals / Non-Goals

**Goals:**
- Add a `state` action to the `session` tool that returns the full persisted message history and the effective context window for a thread.
- Thread the `checkpointer` into the tool runtime options so the action can read persisted state.
- Register the new runtime option key in `CONSUMED_RUNTIME_OPTION_KEYS` so the guard test passes.

**Non-Goals:**
- Not modifying the existing `search`/`reflection` actions or their markdown data source.
- Not building a structured action log or durable record of tool calls/edits/commits.
- Not changing summarization/compaction behavior.

## Decisions

### Decision 1: Read from the checkpointer directly, not the agent

The `state` action needs the persisted state. The `agent` instance is NOT available at build time — `buildToolConfig()` runs before `createDeepAgent` (line 625). So we thread the `checkpointer` (a parameter of `createDeepAgentsOrchestrator(checkpointer)` at line 417, in scope when `buildToolConfig` is called at line 490), not the agent.

- **Alternative considered:** Thread the `agent` instance. Rejected because it is not available at build time.
- **Alternative considered:** Read the summary channel only. Rejected — lossy; helps with "what was the plan" but not "what did I write to line 42."

The action reads `checkpointer.getTuple({ configurable: { thread_id } })` and extracts `tuple.checkpoint.channel_values` (the persisted state values). `values.messages` is the full history; `getEffectiveMessages(values)` is the effective window.

### Decision 2: Wrap the session tool to inject the checkpointer and thread_id

The `session` tool is registered in `buildToolConfig()` via the default case (`TOOLS[toolName]`), which does not inject runtime options. To give `stateImpl` access to the checkpointer and the current thread, wrap the session tool in a `case "session"` that injects `checkpointer` from `runtimeOptions` and the `thread_id` from the runnable config (`runnableConfig?.configurable?.thread_id`).

This mirrors the existing pattern used by `skill`, `poppy`, `audio`, and `image` tools, which wrap the impl to inject runtime options.

### Decision 3: thread_id resolution

The action accepts an optional `threadId` in the input. When absent, it falls back to the current thread from the runnable config. When neither is available, the action returns an error. When the thread has no persisted state, the action returns an empty result (ok: true, empty messages/effectiveMessages).

## Risks / Trade-offs

- [The checkpointer may be null when persistence is disabled] → The action returns `ok: false` with a clear error when no checkpointer is available.
- [A thread with no persisted state] → The action returns an empty result rather than an error, so the agent can distinguish "no history" from "tool failure."
- [The `checkpointer` runtime option key must be registered] → Add it to `CONSUMED_RUNTIME_OPTION_KEYS`; the guard test (`tests/unit/tool_index.test.js`) fails CI otherwise.
