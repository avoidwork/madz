# Design

## Context

madz ships a QuickJS code interpreter (`src/tools/codeInterpreter/index.js`) using `@langchain/quickjs`'s `ReplSession`. The orchestrator registers `createCodeInterpreterMiddleware()` from the same package. Subagents are defined in `createSubagentDefinitions()` (`src/agent/deepAgents.js`).

## Goals / Non-Goals

**Goals:**
- A `task(name, instruction)` function for interpreter contexts
- Depth bounding with configurable maximum
- Self-delegation and privilege-escalation checks
- Clean error messages

**Non-Goals:**
- Changing the interpreter's core execution model
- Exposing the registry to scripts
- Changing the orchestrator's dispatch path

## Decisions

1. **New module `src/agent/taskDispatch.js`.** Exports `createTaskDispatcher({ registry, maxDepth, callerName, callerPermissions })` returning a `task(name, instruction)` async function. Rationale: encapsulates all dispatch logic in one testable unit.

2. **Depth tracked via a closure counter.** Each `createTaskDispatcher` call starts at depth 0; nested dispatchers increment. Rationale: simple, no global state.

3. **Privilege check: caller's permission set must be a superset of the target's.** If the target has a tool the caller doesn't, dispatch is refused. Rationale: prevents escalation.

4. **Self-delegation: compare `name` against `callerName`.** Rationale: trivial check, prevents loops.

5. **Config: `agent.maxDelegationDepth` (default 3).** Rationale: bounded, configurable.

## Risks / Trade-offs

- **Depth counter is per-dispatcher, not global** → A deeply nested chain creates many dispatcher instances. Mitigation: depth is bounded at 3, so the chain is short.
- **Permission check is coarse** → It checks tool names, not arguments. Mitigation: sufficient for the stated threat model (tool-level access).