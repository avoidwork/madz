# Tasks

## 1. Update config.yaml

- [x] 1.1 Append `- "/dev/urandom"` as the last entry of the `sandbox.paths` array in `config.yaml`, yielding `["/tmp", "/home/madz", "/dev/null", "/dev/urandom"]`; verify by parsing `config.yaml` and asserting `sandbox.paths` equals `["/tmp", "/home/madz", "/dev/null", "/dev/urandom"]`

## 2. Add test

- [x] 2.1 Add a test in `tests/unit/config.test.js` that loads `config.yaml` from the project root and asserts `/dev/urandom` is the last entry of the `sandbox.paths` array; verify the test passes

## 3. Verify

- [x] 3.1 Run the config unit tests and verify they pass
- [x] 3.2 Run `npm run lint` and verify it passes
- [x] 3.3 Run `npm run coverage` and verify coverage is maintained

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
