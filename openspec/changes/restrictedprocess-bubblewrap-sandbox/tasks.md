# Tasks

## 1. Container image

- [ ] 1.1 Add `bubblewrap` to the `apt-get install -y` package list in the runtime stage of `Dockerfile` and verify the package list includes it

## 2. Implementation

- [ ] 2.1 Add an exported `buildBwrapArgs(command, network)` helper to `src/tools/restrictedProcess/index.js` that returns the bwrap argument array, including `--unshare-net` only when `network` is false, and verify the helper is exported
- [ ] 2.2 Refactor `executeForeground` to build bwrap args via `buildBwrapArgs(command, network)` and verify the foreground path uses the helper
- [ ] 2.3 Refactor `executeBackground` to build bwrap args via `buildBwrapArgs(command, network)` and verify the background path uses the helper

## 3. Tests

- [ ] 3.1 Extend `tests/unit/tools/restrictedProcess.test.js` with a `buildBwrapArgs` describe block asserting `--unshare-net` is included when network is false and omitted when true, and verify the new tests pass

## 4. Verification

- [ ] 4.1 Run the restrictedProcess unit tests and verify they pass
- [ ] 4.2 Run lint and verify it passes
- [ ] 4.3 Run coverage and verify coverage is maintained

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
