# Tasks

## 1. Home Directory Bind

- [x] 1.1 Resolve the home path once in `buildBwrapArgs()` (`src/tools/restrictedProcess/index.js`) and use that single value for both the `--setenv HOME` entry and the new bind, so the two cannot drift. Verify by reading the built argv: the path after `--setenv HOME` and the source of the corresponding bind are the same value.
- [x] 1.2 Validate the resolved home path through `resolvePath()` from `src/sandbox/pathResolver.js` before mounting, and omit the bind when validation fails or the path does not exist on the host. Verify with a unit test that an out-of-allowlist or missing home produces no home bind and does not throw.
- [x] 1.3 Push the home bind as `--ro-bind-try` so a host without the directory degrades instead of failing to spawn. Verify with a unit test asserting the flag pair appears in the argv when the home exists.
- [x] 1.4 Add unit tests in `tests/unit/tools/restrictedProcess.test.js` covering the home bind in both `network: true` and `network: false` modes. Verify the tests pass, and that removing the bind makes them fail.

## 2. User and Group Database Binds

- [x] 2.1 Add `--ro-bind-try` entries for `/etc/passwd` and `/etc/group` alongside the existing `/etc/*` binds in `buildBwrapArgs()`, with a comment recording that the files are bound rather than the directory and why. Verify by reading the built argv: both files appear as read-only bind sources.
- [x] 2.2 Add unit tests asserting `/etc/passwd` and `/etc/group` appear in the argv in both network modes. Verify the tests pass, and that removing either bind makes them fail.

## 3. Integration Verification

- [x] 3.1 Run the restrictedProcess test file and confirm all cases pass. Verify with `npm test` scoped to `tests/unit/tools/restrictedProcess.test.js`.
- [x] 3.2 Run `npm run lint` and confirm no new violations. Verify the command exits clean.
- [x] 3.3 Confirm the sandbox still starts when the home directory is absent, by building the argv with a home path that does not exist and asserting no throw and no home bind. Verify with the unit test from task 1.2.

## Workflow follow-up

- Archive the OpenSpec change once implementation and audit are complete.
- Record on issue 2753 that the `/tmp` tmpfs divergence remains open as a follow-up.