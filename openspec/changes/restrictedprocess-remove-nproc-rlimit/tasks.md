# Tasks

## 1. Remove nproc from defaults

- [ ] 1.1 Remove the `nproc: 512` line from `DEFAULT_RLIMITS` in `src/tools/restrictedProcess/index.js` and verify `DEFAULT_RLIMITS` no longer contains an `nproc` key
- [ ] 1.2 Raise the default `nofile` limit from 1024 to 4096 in `DEFAULT_RLIMITS` and verify the value is updated

## 2. Update tests

- [ ] 2.1 Update the `buildPrlimitArgs` test in `tests/unit/tools/restrictedProcess.test.js` so it no longer expects `--nproc` by default, and add a case asserting `nproc` is omitted unless explicitly provided; verify the test passes
- [ ] 2.2 Add a regression test that runs a trivial command through `restrictedProcessImpl` with default rlimits and asserts it succeeds (does not fail with `Cannot fork`); verify the test passes

## 3. Verify

- [ ] 3.1 Run the restrictedProcess unit tests and verify they pass
- [ ] 3.2 Run `npm run lint` and verify it passes
- [ ] 3.3 Run `npm run coverage` and verify coverage is maintained

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
