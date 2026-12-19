# Design

## Context

See proposal.md - Why. The `process` tool (`src/tools/process/index.js`) spawns `sh -c <command>` with only a cwd and 30s timeout, and `child.kill()` only kills the parent. madz runs as a non-privileged user (uid 1001, `CapEff=0`) in a `node:26-slim` container on kernel 6.18.56. The probe showed `landlock_add_rule` returning `EOPNOTSUPP`, and `bwrap`/`nsjail`/`firejail` are not installed in the image. `prlimit` (util-linux 2.41.5) is available.

## Goals / Non-Goals

**Goals:**
- Add a `restrictedProcess` tool that runs shell commands under a layered sandbox, coexisting with the existing `process` tool.
- Fix the orphan-process problem via process-group kill.
- Backstop resource exhaustion via `prlimit` rlimits.
- Apply Landlock filesystem control and network default-deny when available.
- Degrade gracefully when any primitive is unavailable — never crash.

**Non-Goals:**
- Changing the `process` tool's behavior.
- Granting container namespace privileges to enable bubblewrap.
- Implementing a full network egress proxy.
- Adding a microVM/gVisor layer.

## Decisions

**Decision 1: Coexist with `process`, not replace it.** The issue allows either. Coexistence is lower-risk: the `process` tool remains the escape hatch for commands that need full privileges, and the new tool is opt-in. The `restrictedProcess` tool is registered as a sibling in `src/tools/index.js`.

**Decision 2: Spawn detached and kill the process group.** `spawn('sh', ['-c', cmd], { detached: true })` makes the child a process-group leader. On timeout, `process.kill(-pid, 'SIGTERM')` signals the whole group, then escalates to `SIGKILL` after a grace window. This fixes the orphan problem where `child.kill()` only kills the parent. Alternative considered: `tree-kill` npm package — rejected to avoid a new dependency; `process.kill(-pid)` is sufficient.

**Decision 3: Apply rlimits via a `prlimit` wrapper.** `prlimit --cpu --as --nofile --nproc sh -c <cmd>` sets resource limits before exec. `prlimit` is the detached process-group leader, so group-kill covers it and its children. If `prlimit` is unavailable, degrade gracefully. Alternative considered: `setrlimit` via a native binding — rejected; `prlimit` is present in the image and requires no native build.

**Decision 4: Landlock via dynamic import with graceful degradation.** `landlock-js` is a native napi binding that may fail to load or return `EOPNOTSUPP`. The tool dynamically imports it, and on any failure skips Landlock and reports `landlock: "unavailable"`. When available, `restrictSelf()` is called before spawning worker threads (thread-scoping footgun), and the command is restricted to read system paths and write only to the workspace.

**Decision 5: Network default-deny is config-driven and reported, not enforced.** True default-deny egress requires container netns changes, which are out of scope. The tool exposes a `network` option (default false) and reports the effective state (`network: "denied"` / `"allowed"`). The container netns remains the real boundary.

**Decision 6: bubblewrap is optional and degrades gracefully.** `bwrap` is not installed in the image. The tool detects it on PATH; if absent, it skips and reports `bwrap: "unavailable"`. When present, it wraps the command with `--unshare-all --cap-drop ALL --die-with-parent --new-session --unshare-net --seccomp`. Enabling bwrap requires container privilege changes, documented as a tradeoff.

**Decision 7: Result shape mirrors `process`.** The tool returns `{ ok, exitCode, stdout, stderr }` on success and `{ ok: false, error }` on failure, consistent with the existing tool so callers can handle both uniformly.

## Risks / Trade-offs

- [Landlock may be unavailable in production] → Graceful degradation; the tool reports `landlock: "unavailable"` and still applies Tier 1 (process-group kill + rlimits).
- [bwrap requires container privilege changes that weaken seccomp] → Documented as a non-goal; bwrap is optional and degrades gracefully.
- [Network default-deny is not truly enforced without netns changes] → The tool reports the effective state; the container netns is the real boundary.
- [`prlimit` may not exist on all systems] → Graceful degradation; the command runs without rlimits and reports the state.
- [Detached children may leak if not unref'd] → Background spawns `unref()` the child; foreground spawns are group-killed on timeout.

## Migration Plan

- Add the `restrictedProcess` tool alongside `process`. No existing behavior changes.
- Rollback: remove the tool registration and the `src/tools/restrictedProcess/` directory; the `process` tool is unaffected.

## Open Questions

None.
