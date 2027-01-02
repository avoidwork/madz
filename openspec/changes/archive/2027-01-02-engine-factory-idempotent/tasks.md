# Tasks

## 1. Implement Idempotent Factory

- [x] 1.1 Add a module-level `let enginePromise = null;` in `src/engine/index.js` and modify `createEngine()` to return the existing promise when already set (in-flight or resolved), otherwise assign and return the in-flight promise. Verify `npm run lint` passes.
- [x] 1.2 Preserve the `createOrchestrator` injection option on the first call only. Verify the existing engine tests still pass.

## 2. Test Repeated Initialization

- [x] 2.1 Add a test for the "Repeated initialization" scenario in `tests/unit/engine/` asserting that two calls to `createEngine()` return the same capability object and do not re-initialize subsystems. Verify the new test passes with `node --test`.
- [x] 2.2 Review existing engine tests that boot multiple engines in one process and adjust for memoization (fresh engine requires separate module/process or module state reset). Verify the engine test suite passes.

## Workflow follow-up

- Commit and push implementation code to the PR.
- Verify the application starts.
- Audit results against goals/specs.
- Archive the OpenSpec change.
- Update the PR title/description.
- Post the audit comment.
