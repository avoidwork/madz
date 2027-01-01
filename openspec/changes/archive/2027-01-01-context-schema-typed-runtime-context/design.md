# Design

## Context

The madz harness assembles a runtime context object at the call site in `index.js` (`runAgent()`) and passes it to the agent via `agent.stream()`'s `configurable` field. Currently this object is untyped — no schema validates its shape. The project already uses Zod v4 for config schemas (`src/config/schemas/`) and tool input validation, so the pattern is well-established.

## Goals / Non-Goals

**Goals:**
- Define a Zod schema (`RunContextSchema`) that declares the allowed context fields with types and optionality.
- Enforce strict mode to reject unknown fields (security allowlist).
- Validate at the call site before the agent receives the context.
- Fail closed: invalid context halts the run with a descriptive error.

**Non-Goals:**
- Changing how context fields are populated.
- Modifying the agent's internal consumption of context.
- Adding runtime secret scanning beyond allowlist rejection.

## Decisions

### 1. Schema location: `src/config/schemas/runContext.js`

Follows the existing pattern — all Zod schemas live in `src/config/schemas/` with one file per schema domain. Exported from the barrel `index.js`.

**Alternative considered:** Co-locating with `src/agent/`. Rejected because the schema is a config-level contract, not agent-internal logic, and the existing convention groups all schemas together.

### 2. Strict mode via `.strict()`

Zod's `.strict()` on `z.object()` rejects any key not declared in the schema. This is the primary security feature — it prevents accidental credential leakage into the context.

**Alternative considered:** `.passthrough()` with a warning log. Rejected because it doesn't enforce the contract — the secret still reaches the agent.

### 3. Validation point: inside `runAgent()` before `agent.stream()`

The `runAgent()` function in `index.js` is the single entry point for all agent invocations (chat, resume, CLI). Validating here catches all paths.

**Alternative considered:** Validating in `callProvider()`. Rejected because `resumeProvider()` bypasses it, creating a gap.

### 4. Error handling: throw on validation failure

Use `RunContextSchema.parse()` (not `.safeParse()`) so a ZodError propagates naturally. The error message from Zod already identifies the failing field and expected type.

## Risks / Trade-offs

- **Future fields require schema updates:** Adding a new context field requires updating `RunContextSchema`. This is intentional — it forces conscious decisions about what belongs in the context.
- **Existing call sites may not conform:** If the current assembly produces fields not in the schema, validation will fail. Mitigation: the schema declares all currently-used fields plus future placeholders.
- **Performance:** Zod parse on a small object is negligible (<1ms). No concern.