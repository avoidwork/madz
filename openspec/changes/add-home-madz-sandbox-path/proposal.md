# Proposal

## Why

The `restrictedProcess` tool runs under bubblewrap with the root filesystem bound read-only, and the configured `sandbox.paths` allowlist is consulted by the file tools via `pathResolver.js`. The logging path `/home/madz` is not currently in the allowlist, so it is not treated as a permitted sandbox path. This change appends `/home/madz` to the end of the `sandbox.paths` array in `config.yaml` so it is included in the sandbox's permitted paths.

## What Changes

- Append `- "/home/madz"` as the last entry of the `sandbox.paths` array in `config.yaml`, yielding `["/tmp", "/home/madz"]`.
- Add a test confirming `/home/madz` is the last entry of the `sandbox.paths` array in `config.yaml`.
- No change to `src/config/config.js` `normalizeSandboxPaths()` — it continues to append the absolute `config.cwd` at runtime.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `sandbox-rte`: The "Filesystem Access Control" requirement changes — the default `sandbox.paths` allowlist now includes `/home/madz` as a permitted path, in addition to `/tmp`.

## Impact

- `config.yaml` — `sandbox.paths` array (lines 203-204).
- `tests/unit/config.test.js` — new test asserting `/home/madz` is the last entry of `sandbox.paths`.
- No API surface change; no schema change.

## Non-goals

- Not modifying `src/config/config.js` `normalizeSandboxPaths()`.
- Not modifying `buildBwrapArgs()` in `src/tools/restrictedProcess/index.js`.
- Not reordering or removing existing `sandbox.paths` entries.
