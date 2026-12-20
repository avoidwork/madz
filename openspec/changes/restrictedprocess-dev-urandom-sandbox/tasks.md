# Tasks

## 1. Implementation

- [ ] 1.1 Add `--ro-bind /dev/urandom /dev/urandom` to the bubblewrap argument list in `buildBwrapArgs()` in `src/tools/restrictedProcess/index.js`, immediately after the `--dev /dev` mount. Verify by running a command that reads `/dev/urandom` (e.g. `head -c 16 /dev/urandom | base64`) inside an actual bubblewrap execution using the updated argument list.

## 2. Tests

- [ ] 2.1 Add or update a unit test in `tests/unit/tools/restrictedProcess.test.js` asserting that `buildBwrapArgs()` includes `--ro-bind /dev/urandom /dev/urandom`. Verify the test passes.

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
