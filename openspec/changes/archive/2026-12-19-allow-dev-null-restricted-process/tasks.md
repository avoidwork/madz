# Tasks

## 1. Configuration

- [x] 1.1 Add `/dev/null` to the `sandbox.paths` list in `config.yaml` and verify the allowlist contains `/tmp`, `/home/madz`, and `/dev/null`

## 2. Tests

- [x] 2.1 Add unit tests in `tests/unit/tools/restrictedProcess.test.js` asserting `cat /dev/null` and `echo "x" 2>/dev/null` succeed through `restrictedProcessImpl` and verify the tests pass
- [x] 2.2 Verify `buildBwrapArgs` emits `--bind /dev/null /dev/null` when iterating `config.sandbox.paths` and verify the existing bind test passes

## 3. Verification

- [x] 3.1 Run `npm run test` and verify the full suite passes
- [x] 3.2 Run `npm run coverage` and verify the coverage report is generated

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
