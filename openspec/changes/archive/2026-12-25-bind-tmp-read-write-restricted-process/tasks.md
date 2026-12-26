# Tasks

## 1. Implementation

- [x] 1.1 Replace the `--tmpfs /tmp` mount in `buildBwrapArgs()` in `src/tools/restrictedProcess/index.js` with a read-write bind `--bind /tmp /tmp`, and verify the function no longer emits `--tmpfs /tmp` and emits `--bind /tmp /tmp`.
- [x] 1.2 Update `tests/unit/tools/restrictedProcess.test.js`: update the `hasTmpfsMount` helper and any assertions expecting `/tmp` to be a tmpfs, and add a test asserting `/tmp` is bound read-write (`--bind /tmp /tmp`), and verify the restrictedProcess test suite passes.
- [x] 1.3 Verify `config.yaml` `sandbox.paths` already includes `/tmp` and confirm no change is needed.

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
