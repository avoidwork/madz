# Tasks

## 1. Core Implementation

- [x] 1.1 Modify `buildBwrapArgs()` in `src/tools/restrictedProcess/index.js` to emit `--share-net` when `network=true` and remove the redundant `--unshare-net` push; verify the unit test for `buildBwrapArgs` passes.

## 2. Tests

- [x] 2.1 Update `tests/unit/tools/restrictedProcess.test.js` so the exact-string assertion and the network presence/absence tests cover `--share-net` (present when `network=true`, absent when `network=false`); verify the restrictedProcess test file passes.

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
