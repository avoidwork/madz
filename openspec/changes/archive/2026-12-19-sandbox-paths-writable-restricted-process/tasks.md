# Tasks

## 1. Implementation

- [x] 1.1 Modify `buildBwrapArgs()` in `src/tools/restrictedProcess/index.js` to iterate `config.sandbox.paths` (falling back to `[]` if undefined) and push `--bind`, `<path>`, `<path>` for each entry after the `--ro-bind / /` root mount. Verify by running the restrictedProcess unit tests.
- [x] 1.2 Update the exact-string assertion in `tests/unit/tools/restrictedProcess.test.js` (lines 108-114) to include the new `--bind` flags, and add a case verifying a writable bind is emitted for each configured `sandbox.paths` entry. Verify by running the restrictedProcess unit tests.

## 2. Verification

- [x] 2.1 Run the restrictedProcess unit tests and confirm they pass.
- [x] 2.2 Run `npm run lint` and `npm run coverage` and confirm no regressions.

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
