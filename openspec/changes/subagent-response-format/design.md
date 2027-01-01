# Design

## Context

See proposal.md — Why. Subagent definitions are built in `src/agent/agentDefinitions.js` and turned
into runnable subagents in `src/agent/deepAgents.js` (`createSubagentDefinitions()`). The subagent's
final output currently flows to the orchestrator as free text. Zod v4 is already a dependency; the
installed deepagents version is used as-is.

## Goals / Non-Goals

**Goals:**

- Optional `responseFormat` Zod schema on subagent definitions.
- Boundary validation of the subagent's final output before it reaches the orchestrator.
- Fail-closed structured errors naming the failing field path (nested paths included).
- Zero behavior change for definitions without `responseFormat`.

**Non-Goals:**

- Prompt-based JSON enforcement, orchestrator-side prose parsing, new dependencies, upstream
  deepagents changes.

## Decisions

1. **Validate at madz's subagent boundary, not via a deepagents-native field.** The installed
   deepagents version's structured-output support is not guaranteed; implementing validation in madz
   code at the point where the subagent's final output is captured keeps the change self-contained
   and version-independent. Alternative considered: rely on an upstream `responseFormat` field —
   rejected because it couples madz to an upstream feature that may not exist in the pinned version.

2. **Parse-then-validate.** The subagent's final text is parsed as JSON (when `responseFormat` is
   present) and validated with `schema.safeParse()`. A parse failure or validation failure both
   produce the same structured error class. Alternative considered: `structuredOutput`/tool-call
   based extraction — rejected as more invasive for this change.

3. **Dedicated error class.** A domain error (e.g. `SubagentResponseFormatError` extending `Error`)
   carries the failing field path(s) joined from Zod's `issues[].path`, per AGENTS.md §3.3. The
   orchestrator receives the error, never the raw text (fail closed).

4. **No automatic retry.** A validation failure surfaces immediately; retry policy belongs to the
   caller/orchestrator, not the boundary. This keeps the boundary simple and avoids hangs on
   reject-everything schemas.

## Risks / Trade-offs

- [Subagents may not reliably emit JSON] → The schema is the contract; failures are loud and
  structured, which is the point of the feature. Callers can bound retries.
- [Unbounded input (megabyte strings/arrays)] → Schemas used by callers should bound lengths; the
  validation layer itself performs a single synchronous parse with no retries, so it cannot hang.
- [Behavior change for existing definitions] → Mitigated by making `responseFormat` strictly
  optional; the no-schema path is untouched and covered by tests.

## Migration Plan

Additive change; no migration. Rollback is a revert of the commit.