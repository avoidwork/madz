# Proposal

## Why

Subagents cannot delegate to other subagents. Composition is forced into the orchestrator, making the delegation tree implicit in prose rather than explicit in code. The QuickJS interpreter already ships — giving it a `task()` global turns it into a place where a subagent can compose others.

## What Changes

- Add a `taskDispatch` module (`src/agent/taskDispatch.js`) providing the `task(name, instruction)` function for interpreter contexts
- Enforce maximum delegation depth (configurable, default 3)
- Validate the target subagent exists in the registry
- Check the caller's permissions against the target's (no privilege escalation)
- Reject self-delegation
- Expose `task()` only within a subagent's interpreter context

## Capabilities

### New Capabilities
- `interpreter-task-dispatch`: Interpreter-dispatched subagent delegation with depth bounding and privilege checks

### Modified Capabilities

(none)

## Impact

- `src/agent/taskDispatch.js` — new module
- `src/tools/codeInterpreter/index.js` — expose `task()` global in subagent context
- `tests/unit/agent/taskDispatch.test.js` — new test file
- No new packages

## Non-goals

- Letting subagents call the task tool directly
- Arbitrary delegation depth
- Exposing the registry to interpreter scripts