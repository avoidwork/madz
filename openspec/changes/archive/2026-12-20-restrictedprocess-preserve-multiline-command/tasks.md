# Tasks

## 1. Implementation

- [x] 1.1 Change `buildBwrapArgs()` to return an argv array ending in `["sh", "-c", command]` instead of a shell string, and verify the multi-line session-ID command runs correctly through `restrictedProcessImpl`.
- [x] 1.2 Add a `buildSpawnArgs()` helper that returns `{ cmd, args, filterFd }`, opening the seccomp filter as fd 3 for the bwrap path, and verify it returns the expected command/argv for the bwrap, prlimit, and plain-shell paths.
- [x] 1.3 Update `executeForeground()` and `executeBackground()` to use `buildSpawnArgs()` and pass the filter fd via the spawn `stdio`, closing it after the child exits, and verify the multi-line command still runs.

## 2. Tests

- [x] 2.1 Update the `buildBwrapArgs` unit test assertions for the array return type, and verify the test passes.
- [x] 2.2 Add a regression test asserting a multi-line command runs without collapsing newlines, and verify it passes.

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
