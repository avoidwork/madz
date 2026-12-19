# Proposal

## Why

The `restrictedProcess` tool runs shell commands under bubblewrap with the entire root filesystem bound read-only (`--ro-bind / /`), so the sandboxed shell cannot write to any path — including the configured `sandbox.paths` allowlist. This makes `restrictedProcess` effectively a read-only shell regardless of the allowlist, which is only consulted by the file tools, not by `restrictedProcess`.

## What Changes

- Modify `buildBwrapArgs()` in `src/tools/restrictedProcess/index.js` to emit a writable `--bind <path> <path>` for each entry in `config.sandbox.paths` (falling back to `[]` if undefined), inserted after the read-only root mount.
- Keep the `--ro-bind / /` root mount unchanged so the rest of the filesystem remains read-only, preserving sandbox isolation.
- Update the exact-string test assertion in `tests/unit/tools/restrictedProcess.test.js` to include the new `--bind` flags, and add a case verifying a writable bind is emitted for each configured `sandbox.paths` entry.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `restricted-process-tool`: The bubblewrap namespace isolation requirement gains a new scenario — the sandboxed command SHALL be able to write to each path in `config.sandbox.paths` via writable binds, while the rest of the filesystem remains read-only.

## Impact

- `src/tools/restrictedProcess/index.js` — `buildBwrapArgs()` at lines 90-100; `config` loaded at line 11 via `loadConfig()`.
- `tests/unit/tools/restrictedProcess.test.js` — exact-string assertion at lines 108-114.
- `config.sandbox.paths` is normalized at runtime by `normalizeSandboxPaths()` in `src/config/config.js`, which appends the absolute `config.cwd`.

## Non-goals

- No changes to `pathResolver.js`, the file tools, or the config schema.
- No change to the `--ro-bind / /` root mount or to network/rlimit behavior.
- No change to the Landlock filesystem control layer.
