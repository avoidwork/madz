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

1. **Use deepagents' native `SubAgent.responseFormat` field.** The installed deepagents 1.18.0
   supports `responseFormat` on declarative subagent specs: `createSubAgent` passes it to
   `createAgent`, the model produces a schema-conforming structured response via tool-calling, and
   the task tool returns `JSON.stringify(structuredResponse)` to the orchestrator — replacing the
   default last-message free-text extraction. madz wires the field through
   `createSubagentDefinitions()` instead of reimplementing boundary validation. Alternative
   considered: madz-side parse-then-validate post-processing — rejected because the native path
   already validates (langchain `ToolStrategy.parse` throws `StructuredOutputParsingError` on
   mismatch) and avoids duplicating library behavior.

2. **Fail closed at the boundary.** A non-conforming result surfaces as a structured error naming
   the failing field path (from the validation error's `issues`/`path` data); the raw text is never
   passed through. madz wraps the dispatch boundary so a `StructuredOutputParsingError` (or any
   validation failure) becomes a `SubagentResponseFormatError` domain error carrying the failing
   field path(s), per AGENTS.md §3.3.

3. **Dedicated error class.** `SubagentResponseFormatError extends Error` carries the subagent name
   and the failing field path(s), so the orchestrator and logs can branch precisely.

4. **No automatic retry in madz.** langchain's ToolStrategy default is auto-retry on mismatch;
   madz does not add its own retry loop. A reject-everything schema errors out rather than hanging.

## Risks / Trade-offs

- [Subagents may not reliably emit JSON] → The schema is the contract; failures are loud and
  structured, which is the point of the feature. Callers can bound retries.
- [Unbounded input (megabyte strings/arrays)] → Schemas used by callers should bound lengths; the
  validation layer itself performs a single synchronous parse with no retries, so it cannot hang.
- [Behavior change for existing definitions] → Mitigated by making `responseFormat` strictly
  optional; the no-schema path is untouched and covered by tests.

## Migration Plan

Additive change; no migration. Rollback is a revert of the commit.