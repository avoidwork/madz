# Proposal

## Why

The QuickJS code interpreter middleware (`@langchain/quickjs` v0.6.7, already a dependency) ships a built-in subagent bridge that installs a `task()` global in the REPL, but madz wires `createCodeInterpreterMiddleware()` with no options — the bridge is never activated. Agents cannot express orchestration patterns (fan-out/synthesize, classify-and-act, adversarial verification, tournament, loop-until-done) as code; every subagent dispatch costs a sequential tool-call round trip.

## What Changes

- Add `src/agent/interpreterSubagents.js`: a pure option builder that validates madz-side configuration (`agent.interpreterSubagents` allowlist, `agent.interpreterSubagentConcurrency`) and returns the code-interpreter middleware options that activate the subagent bridge.
- Wire the builder into `createCodeInterpreterMiddleware(...)` in `src/agent/deepAgents.js` so the REPL exposes a `task()` global dispatching configured subagents.
- Ensure the deepagents `task` tool is present in the orchestrator's tool surface so the middleware's `findTaskTool` resolves and the bridge goes live.
- Enforce a madz-side subagent-type allowlist: when configured, `task()` dispatches outside the allowlist are rejected before the subagent runs.
- Document the five orchestration patterns at the wiring site and in the design doc (the library auto-injects a detailed subagent prompt when the bridge is active).

## Capabilities

### New Capabilities

- `interpreter-subagent-dispatch`: Programmatic subagent dispatch from inside the QuickJS code interpreter — the `task()` global, concurrency bounding, allowlist enforcement, and recursion protection.

### Modified Capabilities

- `code-interpreter`: The orchestrator's code-interpreter middleware now activates the subagent bridge (`subagents: true`, bounded concurrency), changing what the REPL exposes to the model.

## Impact

- **Code:** `src/agent/deepAgents.js` (middleware wiring), new `src/agent/interpreterSubagents.js`, possibly `src/tools/index.js` (orchestrator tool surface), `src/config/` (new config keys).
- **Dependencies:** none — `@langchain/quickjs` 0.6.7 already supports the bridge.
- **Tests:** new `tests/unit/agent/interpreterSubagents.test.js`.
- **Security:** allowlist gates dispatchable subagent types; concurrency cap bounds fan-out; the library blocks recursive REPL re-entry from inside a dispatch.

## Non-goals

- Changing the standalone first-class `codeInterpreter` tool (`src/tools/codeInterpreter/index.js`) — it has no agent context and stays isolated.
- Reimplementing dispatch/queueing in madz — the library bridge is reused as-is.
- Live end-to-end dispatch tests requiring model credentials (CI runs unit tests only).
- Per-tool PTC allowlist changes (the library `ptc` option is untouched).