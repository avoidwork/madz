# Proposal

## Why

Subagents return free text today, so the orchestrator must interpret prose — parse a summary, extract a
verdict, guess at structure. For subagents whose job is a judgement (code review findings, security
severities, test pass/fail), the orchestrator needs a contract it can branch on, not prose. A prompt
instruction to "return JSON" is not enforcement; the model will occasionally ignore it and the
orchestrator will silently mis-handle the result.

## What Changes

- Add an optional `responseFormat` field (a Zod schema) to subagent definitions.
- When present, the subagent's final output is validated against the schema at the subagent boundary
  before it reaches the orchestrator; on success the orchestrator receives the parsed structured object.
- On validation failure, a structured error naming the failing field path (including nested paths) is
  surfaced. Validation fails closed: the raw text is never passed through as a fallback.
- Subagents without `responseFormat` keep today's free-text behavior exactly.
- No new dependencies (zod is already a dependency).

## Capabilities

### New Capabilities

- `subagent-response-format`: Schema-validated, typed results from subagents — optional `responseFormat`
  Zod schema on subagent definitions, boundary validation, fail-closed structured errors naming the
  failing field path, and unchanged free-text behavior when no schema is declared.

### Modified Capabilities

- `subagent-definitions`: The Subagent Definition Framework requirement gains support for an optional
  `responseFormat` on generated subagent definitions, validated at the subagent boundary.

## Impact

- **Code**: `src/agent/agentDefinitions.js` (definition shape), `src/agent/deepAgents.js`
  (`createSubagentDefinitions()` and the subagent boundary where final output is captured), and any
  registry plumbing in `src/agent/agentRegistry.js` if definitions pass through it.
- **Dependencies**: none — zod is already a dependency; deepagents' installed version is used as-is
  (validation is implemented at madz's subagent boundary rather than relying on an upstream field).
- **Tests**: new unit tests under `tests/unit/agent/` and an integration test for structured dispatch.
- **Security**: validation fails closed; schemas used by callers should bound array/string lengths;
  validation errors name field paths only and must not leak secrets.

## Non-goals

- Prompt-engineering changes to force JSON output (a prompt instruction is not enforcement).
- Orchestrator-side prose parsing (that is the current behavior being replaced).
- Changes to subagents that do not declare `responseFormat`.
- New packages or upstream deepagents modifications.