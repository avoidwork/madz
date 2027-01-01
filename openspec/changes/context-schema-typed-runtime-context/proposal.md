# Proposal

## Why

The per-run runtime context passed to the agent is an untyped object assembled ad hoc at the call site. Nothing validates its shape, so a misspelled field silently reads `undefined`, a secret can be smuggled in undetected, and a consumer can read a field that was never set. The context is the contract between the harness and the agent — an untyped contract is not a contract.

## What Changes

- Add a `RunContextSchema` Zod object declaring the allowed context fields (`sessionId`, `model`, `cwd`, `userId`, `featureFlags`) with types and optionality.
- Enforce strict mode (`.strict()`) so unknown fields are rejected — the schema acts as a security allowlist.
- Validate the assembled context at the call site before passing it to the agent stream; a validation failure halts the run (fail closed).
- Add unit tests covering conforming, missing-required, unknown-field, optional-absent, and wrong-type cases.

## Non-goals

- Changing how context fields are populated (assembly logic stays the same).
- Adding runtime secret scanning beyond the allowlist rejection.
- Modifying the agent's internal consumption of context fields.

## Capabilities

### New Capabilities

- `run-context-schema`: Typed, validated per-run runtime context contract between the harness and the agent. Covers schema definition, strict-mode enforcement, call-site validation, and fail-closed error behavior.

### Modified Capabilities

(none)

## Impact

- **New file:** `src/config/schemas/runContext.js` — schema definition.
- **Modified file:** `index.js` — add validation call in `runAgent()` before `agent.stream()`.
- **New file:** `tests/unit/config/schemas/runContext.test.js` — unit tests.
- **Dependencies:** zod (existing, no new packages).
- **Security:** Schema is an allowlist; no secret fields may be declared.