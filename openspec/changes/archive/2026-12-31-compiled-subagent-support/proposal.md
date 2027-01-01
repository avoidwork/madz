# Proposal

## Why

Workflows already expressed as LangGraph graphs (multi-step RAG pipelines, code-generation graphs) cannot be delegation targets — they must be reimplemented as deepagents subagent definitions, duplicating logic and losing graph expressiveness. deepagents ^1.18.0 ships a `CompiledSubAgent` definition type that wraps a pre-compiled runnable; madz should bridge the two worlds so any compiled graph becomes a delegation target with zero reimplementation (issue #2869).

## What Changes

- Add a `compiledGraphs` config section (Zod schema, defaults to `{}`) accepting named graph definitions: required `path` (module file path) and `name` (exported graph variable), optional `description`, `tools` allowlist, and `mode` (`isolated`|`fork`).
- Add `src/agent/compiledGraphs.js`: validates each import path against the project root (rejecting traversal, absolute escapes, and bare specifiers — OWASP arbitrary-code-execution defense), dynamically imports the module, resolves the named export, and compiles it (`.compile()` for `StateGraph` exports; already-compiled runnables accepted as-is). Per-graph failures are logged and skipped — startup never crashes on one bad entry.
- Wrap each loaded graph as a deepagents `CompiledSubAgent` definition (`{ name, description, runnable, mode? }`) and merge them alongside declarative and async subagent definitions in `createDeepAgentsOrchestrator`.
- Surface per-graph tool allowlists in the definition description (validated against the built tool set; unknown names logged and skipped), matching how declarative subagents advertise their tools.

## Non-goals

- No `responseFormat` injection — compiled graphs own their output shape.
- No hot-reloading or remote graph fetching.
- No eager resolution of circular graph references; delegation-time cycles stay bounded by the task tool.
- No TUI settings-panel exposure for `compiledGraphs`.

## Capabilities

### New Capabilities

- `compiled-subagents`: Configuration, loading, validation, and registration of pre-compiled LangGraph graphs as `CompiledSubAgent` delegation targets — covering the `compiledGraphs` config schema, import-path security validation, graph compilation, definition shape, tool-allowlist scoping, and fail-soft startup behavior.

### Modified Capabilities

- `subagent-definitions`: The subagent definition framework requirement changes — the framework now also supports compiled-graph definitions built from the `compiledGraphs` config, passed to the orchestrator alongside sync and async definitions.

## Impact

- **Code**: `src/config/schemas/compiledGraphs.js` (new), `src/config/schemas/index.js`, `src/config/config.js`, `src/agent/compiledGraphs.js` (new), `src/agent/deepAgents.js` (merge wiring in `createDeepAgentsOrchestrator`).
- **Dependencies**: none new — deepagents ^1.18.0 (`CompiledSubAgent` type verified) and `@langchain/langgraph` ^1.8.2 are already dependencies.
- **Behavior**: zero change when `compiledGraphs` is unconfigured (off by default, mirroring `subAgentsAsync`).
- **Tests**: new `tests/unit/config/schemas/compiledGraphs.test.js` and `tests/unit/agent/compiledGraphs.test.js` plus fixture graph modules.