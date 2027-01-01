# Design

## Context

madz subagents are built in `createSubagentDefinitions()` (`src/agent/deepAgents.js`) from `AGENT_CONFIGS` entries in `src/agent/agentDefinitions.js`. Each definition carries `name`, `description`, `model`, `tools`, `middleware`, and optional `mode`/`interruptOn`/`skills`. These are `SubAgent`-shaped objects passed to `createDeepAgent()` via the `subagents` option.

The deepagents library (v1.18.0) exports a `CompiledSubAgent` interface: `{ name: string, description: string, runnable: ReactAgent | Runnable, mode?: "isolated" | "fork" }`. The `createDeepAgent()` function accepts `subagents?: (SubAgent | CompiledSubAgent)[]`, so compiled definitions pass through without library changes.

## Goals / Non-Goals

**Goals:**
- One factory function that validates and constructs compiled subagent definitions
- Fail-fast validation at construction time
- Integration into the orchestrator's subagent array
- Consistent fork-mode behavior

**Non-Goals:**
- Config-declared graphs (code objects only)
- Per-graph permission enforcement (trust boundary is explicit)
- Changes to the deepagents library

## Decisions

1. **New exported factory `createCompiledSubagentDefinition({ name, description, graph, mode })`.** Rationale: mirrors the existing `createSubagentDefinitions()` pattern but for graph-backed agents. Validation is synchronous and throws `TypeError` on invalid input. Alternative: inline validation in the orchestrator — rejected, duplicates logic and doesn't expose a reusable API.

2. **Validation rejects both prompt and graph fields.** A definition carrying `prompt`/`systemPrompt` AND `graph` is ambiguous — the SDK would need to choose. Rejecting at construction is the least-surprising behavior. Alternative: prefer graph silently — rejected, hides configuration errors.

3. **Fork-mode stripping reuses the same logic as prompt-based definitions.** When `config.agent?.subagentForkMode` is falsy and `mode === "fork"`, delete the field. Rationale: consistent behavior regardless of definition type.

4. **No `interruptOn` on compiled definitions.** The `CompiledSubAgent` interface does not have this field. The existing security validation (empty interruptOn on write-capable subagents) is skipped for compiled definitions since they don't carry `tools` in the same way.

5. **Compiled definitions are passed through a separate parameter or registration mechanism.** The orchestrator accepts an optional `compiledDefinitions` array (or the factory is called externally and results are merged). Rationale: compiled graphs come from code, not from `AGENT_CONFIGS`, so they don't flow through `createSubagentDefinitions()`.

## Risks / Trade-offs

- **A compiled graph that throws at dispatch time** → The error propagates through the SDK's normal error handling; the run does not hang.
- **A graph requiring state madz does not provide** → The SDK produces a clear error at graph invocation time.
- **TOCTOU on graph registration** → Not applicable; graphs are resolved at startup, not at dispatch.