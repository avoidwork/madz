# Proposal

## Why

madz subagents are constructed from a name, a prompt, and a tool list. That covers the common case — a subagent that reasons and calls tools. It does not cover a subagent that *is* a graph: a compiled LangGraph workflow with its own nodes, edges, and state machine. Without `CompiledSubAgent` support, the only way to use one is to reimplement its logic as a prompt, which loses the graph's structure and determinism.

## What Changes

- Add `createCompiledSubagentDefinition()` factory function that validates and constructs a `CompiledSubAgent`-shaped definition from `{ name, description, graph, mode? }`
- Reject definitions carrying both prompt and graph (configuration error at construction time)
- Reject definitions carrying neither
- Integrate compiled subagent definitions into the orchestrator's subagent array passed to `createDeepAgent()`
- Apply `subagentForkMode` stripping logic to compiled definitions

## Capabilities

### New Capabilities
- `compiled-subagent`: Support for subagent definitions backed by compiled LangGraph graphs instead of prompt-and-tools agents

### Modified Capabilities

(none)

## Impact

- `src/agent/deepAgents.js` — new factory function, orchestrator integration
- `tests/unit/agent/` — new test file for compiled subagent validation
- No new dependencies (deepagents already exports `CompiledSubAgent` type)
- No config changes (graphs are code objects, not config values)

## Non-goals

- Per-agent sandbox permission enforcement on compiled graphs (trust boundary is explicit: graphs come from code)
- Config-declared graphs (a compiled graph is a code object, not a config value)
- Changes to the deepagents library itself
- Gating reads or observability on compiled subagents