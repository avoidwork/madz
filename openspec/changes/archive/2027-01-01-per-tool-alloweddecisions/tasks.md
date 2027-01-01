# Tasks

## 1. Configuration Schema

- [x] 1.1 Create `src/config/schemas/interrupt.js` with a Zod schema modeling `interrupt.tools.<toolName>.allowedDecisions` as an array of non-empty unique strings, using `.strict()` and defaulting to an empty object.
- [x] 1.2 Export `InterruptSchema` from `src/config/schemas/index.js`.
- [x] 1.3 Import and wire `InterruptSchema` into the root `ConfigSchema` in `src/config/config.js` as `interrupt: InterruptSchema.default({})`.
- [x] 1.4 Add an `interrupt:` section to `config.yaml` with an empty default (`interrupt: {}`).

## 2. Decision Validation Module

- [x] 2.1 Create `src/shared/decisionValidation.js` exporting `validateDecision(decision, allowedDecisions)` that returns the decision if valid, or throws an Error with a descriptive message.
- [x] 2.2 Implement the construction-time guard: a helper that rejects an empty `allowedDecisions` array at interrupt construction.

## 3. Interrupt Payload Enhancement

- [x] 3.1 Modify `surfaceInterrupt` in `src/stream/interrupt.js` to pass through `allowedDecisions` from the interrupt value when present.

## 4. Tests

- [x] 4.1 Create `tests/unit/shared/decisionValidation.test.js` with unit tests covering: valid decision accepted, undeclared decision refused, non-string refused, empty set refused, null refused.
- [x] 4.2 Extend `tests/unit/stream/interrupt.test.js` with tests for `allowedDecisions` passthrough in the emitted event.
- [x] 4.3 Create `tests/unit/config/interrupt.test.js` (or extend existing config tests) to verify the Zod schema validates correctly.