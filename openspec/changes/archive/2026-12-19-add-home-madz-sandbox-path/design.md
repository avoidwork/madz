# Design

## Context

See proposal.md - Why. The `sandbox.paths` array in `config.yaml` currently contains only `["/tmp"]` at lines 203-204. The `restrictedProcess` tool runs under bubblewrap with the root filesystem bound read-only, and `sandbox.paths` is the allowlist consulted by the file tools via `pathResolver.js`. The logging path `/home/madz` is not in the allowlist.

## Goals / Non-Goals

**Goals:**
- Append `/home/madz` as the last entry of the `sandbox.paths` array in `config.yaml`.
- Add a test confirming `/home/madz` is the last entry of `sandbox.paths`.

**Non-Goals:**
- Modifying `src/config/config.js` `normalizeSandboxPaths()` — it already appends the absolute `config.cwd` at runtime and is independent of this static entry.
- Modifying `buildBwrapArgs()` in `src/tools/restrictedProcess/index.js`.
- Reordering or removing existing `sandbox.paths` entries.

## Decisions

- **Static config entry rather than runtime append.** The issue explicitly requests `/home/madz` be added to `config.yaml`. The runtime `normalizeSandboxPaths()` continues to append `config.cwd` independently; the two mechanisms are orthogonal and do not conflict.
- **Append after `/tmp`, not before.** The issue specifies `/home/madz` as the last entry. The array becomes `["/tmp", "/home/madz"]`.
- **No schema change.** `sandbox.paths` is already a string array in the config schema; adding a value requires no schema modification.
- **Test placement in `tests/unit/config.test.js`.** The existing `config.yaml completeness` describe block already reads `config.yaml` from the project root via `readFileSync` + `js-yaml` `load` and asserts on parsed structure. The new test follows this exact pattern.

## Risks / Trade-offs

- [Adding `/home/madz` to the allowlist expands the writable/readable sandbox scope] → Intentional: the issue explicitly requests this path be permitted. The path is scoped narrowly to a single logging directory, not the entire filesystem.
