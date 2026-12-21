# Proposal

## Why

The `restrictedProcess` tool's error handling has four defects that cause crashes and false success reports. The background execution path has no `error` listener, so a spawn failure throws an uncaught exception and kills the host process. Signal deaths are masked as exit code 0, timeouts are indistinguishable from normal runs, and background spawn failures return `ok: true` with an undefined pid. These make the tool unreliable for long-running or crash-prone commands.

## What Changes

- Add a `child.on("error", ...)` listener in `executeBackground` so a spawn failure returns `{ ok: false, error }` instead of crashing the host.
- Change the foreground exit handler to use `code ?? 0` and surface the `signal` field, so signal deaths are reported with a non-zero exit and the signal name.
- Set a `timedOut: true` flag on the result when the timeout fires, so timeouts are distinguishable from normal runs.
- Return `{ ok: false, error }` from `executeBackground` when `child.pid` is undefined (spawn failure), instead of `ok: true` with an undefined pid.
- Add regression tests covering background spawn failure, signal death, and timeout.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `restricted-process-tool`: Add a requirement that the tool reports spawn failures, signal deaths, and timeouts accurately instead of crashing or masking them as success.

## Impact

- `src/tools/restrictedProcess/index.js` — `executeForeground` exit and timeout handlers, `executeBackground` spawn/error handling.
- `tests/unit/tools/restrictedProcess.test.js` — new regression tests.
- No API, dependency, or config changes.

## Non-goals

- No change to the sandbox primitives (bwrap, prlimit, Landlock, seccomp) themselves.
- No change to the tool's Zod schema or public interface.
- No change to the `process` tool (the unrestricted counterpart).
