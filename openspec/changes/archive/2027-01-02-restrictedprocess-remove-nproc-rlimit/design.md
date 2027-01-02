# Design

## Context

See proposal.md - Why. The `restrictedProcess` tool's `DEFAULT_RLIMITS` object in `src/tools/restrictedProcess/index.js` currently sets `nproc: 512`. `RLIMIT_NPROC` is a per-UID aggregate cap, so setting it breaks legitimate commands once the user's aggregate process count crosses the threshold. The `buildPrlimitArgs` function already omits any rlimit whose value is `undefined`, so removing the default is sufficient to stop emitting `--nproc`.

## Goals / Non-Goals

**Goals:**
- Remove `nproc` from `DEFAULT_RLIMITS` so it is not emitted by default.
- Raise the default `nofile` ceiling from 1024 to 4096 to avoid `EMFILE` in build/test runners.
- Keep `as` (2GB) and `cpu` (60s) as justified per-process bounds.
- Update the `buildPrlimitArgs` tests and add a regression test.

**Non-Goals:**
- Removing the `nproc` option from the tool's input schema — callers may still set it explicitly.
- Changing the `process` tool or any other sandbox primitive.
- Changing `cpu` or `as` defaults.

## Decisions

- **Remove `nproc` from `DEFAULT_RLIMITS` rather than raising it.** The bug is that `nproc` is set at all, not its value. `buildPrlimitArgs` already omits `undefined` values, so no change to that function is needed.
- **Raise `nofile` to 4096.** 1024 is low for build/test runners that open many file descriptors. 4096 stays well under the system hard limit (typically 1048576) while being generous enough for legitimate workloads.
- **Keep `as` at 2GB.** The existing comment documents that a low `RLIMIT_AS` breaks `sh`/`dash`; 2GB is a generous ceiling that still bounds runaway memory.
- **Keep `cpu` at 60s.** This is a reasonable per-process CPU bound and does not break legitimate commands.
- **The `effectiveRlimits = { ...DEFAULT_RLIMITS, ...rlimits }` merge** in `restrictedProcessImpl` means a caller-provided `nproc` still works; only the default is removed.

## Risks / Trade-offs

- [Removing `nproc` means the tool no longer bounds the aggregate process count] → Intentional: `RLIMIT_NPROC` is a system-wide per-UID cap, not a per-process sandbox boundary. The remaining rlimits (`cpu`, `as`, `nofile`) provide per-process bounds.
- [The `--as` cap can cause command-execution tests to fail on GitHub `ubuntu-latest` runners only] → Documented in the source NOTE; the regression test must be robust to this environment.
