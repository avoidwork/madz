# Proposal

## Why

The `restrictedProcess` sandbox denies reads and writes to `/dev/null` even though the device is world-writable (`crw-rw-rw-`). This breaks any command using `>/dev/null` or `2>/dev/null` redirects, and breaks tools that shell out to `git`, which opens `/dev/null` for repository detection.

## What Changes

- Add `/dev/null` to the `sandbox.paths` allowlist in `config.yaml`, so the bwrap `--bind` loop emits `--bind /dev/null /dev/null` and the device becomes writable inside the sandbox.
- Add unit tests in `tests/unit/tools/restrictedProcess.test.js` asserting `cat /dev/null` and `echo "x" 2>/dev/null` succeed through `restrictedProcessImpl`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `restricted-process-tool`: The bubblewrap namespace isolation requirement is updated so the writable `config.sandbox.paths` binds include `/dev/null`, making the device readable and writable inside the sandbox.

## Impact

- `config.yaml` — `sandbox.paths` allowlist gains `/dev/null`.
- `src/tools/restrictedProcess/index.js` — no change; the `--bind` loop already iterates `config.sandbox.paths`.
- `tests/unit/tools/restrictedProcess.test.js` — new tests for `/dev/null` reads and redirects.
- `src/config/schemas/sandbox.js` — no change; `config.yaml` overrides the schema default.

## Non-goals

- No change to the bwrap flag-building logic in `src/tools/restrictedProcess/index.js`.
- No change to the schema default in `src/config/schemas/sandbox.js`.
- No change to the `--ro-bind / /` isolation model.
