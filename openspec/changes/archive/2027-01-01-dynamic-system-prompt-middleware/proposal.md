# Proposal

## Why

The system prompt is built once at bootstrap and frozen for the life of the process. When state changes between sessions — active project, available skills, current date, granted permissions — the agent acts on stale instructions with no visible indication. A dynamic middleware that rebuilds the prompt per model call eliminates this class of silent failure.

## What Changes

- Add `createDynamicSystemPromptMiddleware({ build, inputs })` factory at `src/agent/middleware/dynamicSystemPrompt.js`
- The factory returns a langchain middleware that intercepts `wrapModelCall`, computes a shallow-equality fingerprint of declared inputs, and rebuilds the prompt only when inputs change
- Validation rejects empty strings and non-string returns with descriptive errors
- Builder exceptions propagate without caching — no stale prompt is ever used
- Unit tests covering caching, invalidation, validation, and error propagation

## Non-goals

- Integration into `deepAgents.js` orchestrator (follow-up PR)
- Deep equality comparison on inputs (shallow is the contract)
- Cross-thread or cross-user cache sharing (each instance owns its cache)

## Capabilities

### New Capabilities
- `dynamic-system-prompt`: Per-run system prompt rebuilding with input-declared caching, validation, and error propagation

### Modified Capabilities

(none)

## Impact

- New file: `src/agent/middleware/dynamicSystemPrompt.js`
- New test file: `tests/unit/agent/dynamicSystemPrompt.test.js`
- No changes to existing files (middleware ships in isolation)
- No new dependencies (uses existing `langchain` and `@langchain/core`)