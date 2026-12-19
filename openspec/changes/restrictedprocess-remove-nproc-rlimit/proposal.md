# Proposal

## Why

The `restrictedProcess` tool applies a default `nproc` rlimit of 512 via `DEFAULT_RLIMITS`. `RLIMIT_NPROC` is a per-UID aggregate process/thread cap across the whole system, not a per-process cap. Setting it at all causes legitimate commands (builds, npm, test runners that spawn workers) to fail with `sh: 1: Cannot fork` once the user's aggregate process count crosses the threshold. The bug is that `nproc` should not be set at all.

## What Changes

- Remove `nproc: 512` from `DEFAULT_RLIMITS` in `src/tools/restrictedProcess/index.js`. Do not replace it with a higher value.
- Raise the default `nofile` limit from 1024 to 4096 so build/test runners that open many file descriptors do not hit `EMFILE`.
- Keep `as` (2GB) and `cpu` (60s) as-is; both are already justified as per-process bounds.
- Update the `buildPrlimitArgs` test so it no longer expects `--nproc` by default, and add a case asserting `nproc` is omitted unless explicitly provided.
- Add a regression test that runs a trivial command through `restrictedProcessImpl` with default rlimits and asserts it succeeds (does not fail with `Cannot fork`).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `restricted-process-tool`: The "Resource limits via prlimit" requirement changes — the default resource limits no longer include `nproc`, and the default `nofile` ceiling is raised. The tool still applies `--cpu`, `--as`, and `--nofile` by default, and still applies `--nproc` only when explicitly provided by the caller.

## Impact

- `src/tools/restrictedProcess/index.js` — `DEFAULT_RLIMITS` object.
- `tests/unit/tools/restrictedProcess.test.js` — `buildPrlimitArgs` tests and a new regression test.
- No API surface change: the `rlimits` option still accepts `nproc`; only the default is removed.

## Non-goals

- Not changing the `cpu` or `as` defaults.
- Not removing the `nproc` option from the tool's input schema — callers may still set it explicitly.
- Not changing the `process` tool or any other sandbox primitive.
