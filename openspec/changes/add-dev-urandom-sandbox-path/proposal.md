# Proposal

## Why

The `restrictedProcess` tool runs under bubblewrap with the root filesystem bound read-only, and the configured `sandbox.paths` allowlist is consulted by the file tools via `pathResolver.js`. The project's `.skills/` skills generate session IDs with `head -c 8 /dev/urandom` (create-feature, review-code, update-semver), but `/dev/urandom` is not in the allowlist, so those reads are denied inside the sandbox.

## What Changes

- Append `- "/dev/urandom"` as the last entry of the `sandbox.paths` array in `config.yaml`, yielding `["/tmp", "/home/madz", "/dev/null", "/dev/urandom"]`.
- Add a test confirming `/dev/urandom` is the last entry of the `sandbox.paths` array in `config.yaml`.
- No change to `src/config/config.js` `normalizeSandboxPaths()` — it continues to append the absolute `config.cwd` at runtime.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `restricted-process-tool`: The bubblewrap namespace isolation requirement changes — the `config.sandbox.paths` allowlist now includes `/dev/urandom` as a permitted path, in addition to `/tmp`, `/home/madz`, and `/dev/null`.

## Impact

- `config.yaml` — `sandbox.paths` array (lines 203-207).
- `tests/unit/config.test.js` — new test asserting `/dev/urandom` is the last entry of `sandbox.paths`.
- No API surface change; no schema change.

## Non-goals

- Not modifying `src/config/config.js` `normalizeSandboxPaths()`.
- Not modifying `buildBwrapArgs()` in `src/tools/restrictedProcess/index.js`.
- Not reordering or removing existing `sandbox.paths` entries.
