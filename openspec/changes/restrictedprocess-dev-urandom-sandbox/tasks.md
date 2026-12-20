# Tasks

## 1. Implementation

- [ ] 1.1 Add an explicit `--ro-bind /dev/urandom /dev/urandom` to the bubblewrap argument list in `buildBwrapArgs()` in `src/tools/restrictedProcess/index.js`, immediately after the `--dev /dev` block, and verify the generated bwrap args include the bind via the unit test in 1.2.

## 2. Tests

- [ ] 2.1 Add a unit test in `tests/unit/tools/restrictedProcess.test.js` asserting `buildBwrapArgs()` includes an explicit `/dev/urandom` bind, and verify the restrictedProcess test suite passes.

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
