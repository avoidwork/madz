# Tasks

## 1. Decision validation module

- [ ] 1.1 Create `src/stream/decisions.js` with `DecisionError` (extends `Error`), `normalizeAllowedDecisions(list)` (non-empty array of non-empty unique strings or throws `DecisionError`), `validateDecision(decision, allowedDecisions)` (string in set or throws `DecisionError` naming the permitted set), and the pending-interrupt registry (`recordPendingDecisions(interruptId, list)`, `takePendingDecisions(interruptId)`). JSDoc on every public export. Verify: `node --test tests/unit/stream/decisions.test.js` passes.
- [ ] 1.2 Write `tests/unit/stream/decisions.test.js` covering: valid declaration normalizes; empty list throws; non-string/non-unique entries throw; valid decision returns; undeclared decision throws with permitted set in message; non-string decision throws; registry record/take round-trip; take of unknown id returns undefined; take consumes the entry. Verify: `node --test tests/unit/stream/decisions.test.js` passes.

## 2. Interrupt surfacing

- [ ] 2.1 Update `src/stream/interrupt.js` `surfaceInterrupt()`: when the interrupt value carries `allowedDecisions`, normalize it (refusing an empty/invalid list with `DecisionError`), record it in the pending registry keyed by interrupt id, and include `allowedDecisions` on the emitted event; when absent, emit the event unchanged. Verify: `node --test tests/unit/stream/interrupt.test.js tests/unit/stream/decisions.test.js` passes.
- [ ] 2.2 Extend `tests/unit/stream/interrupt.test.js`: interrupt with declared decisions emits them and records the pending set; interrupt with an empty `allowedDecisions` throws `DecisionError`; interrupt without declaration emits no `allowedDecisions` field (existing assertions unchanged). Verify: `node --test tests/unit/stream/interrupt.test.js` passes.

## 3. Resume validation

- [ ] 3.1 Update `resumeProvider()` in `index.js` to validate the answer against the recorded allowed set for the pending interrupt before issuing `Command({ resume })`, refusing undeclared/non-string decisions and resumes with no recorded set when one was expected, with a clear `DecisionError`. Verify: `npm run lint` passes and existing tests still pass.
- [ ] 3.2 Add integration-style unit coverage for the resume path: pause on a tool declaring three decisions, resume with each declared decision (accepted), resume with an undeclared decision (refused), resume after the pending entry is consumed (refused). Verify: the new test file passes under `node --test`.

## 4. Verification

- [ ] 4.1 Run the scoped test files, `npm run lint`, and `npm run coverage`; confirm no regressions in the existing interrupt tests and coverage is maintained. Verify: all commands exit 0.

## Workflow follow-up

- Archive this change via the openspec-archive-change workflow after implementation.