# Proposal

## Why

The `process` tool (`src/tools/process/index.js`) executes arbitrary shell commands via `spawn('sh', ['-c', command])` with only a cwd and a 30s timeout, and `child.kill()` only kills the parent — leaving grandchildren (e.g. `npm install` postinstall → `curl`) to escape on timeout. This is the highest-risk surface in the harness: a prompt-injection that steers the model to emit an arbitrary command runs with the app's full privileges. The environment, not text-matching, must be the security boundary.

## What Changes

- Add a new `restrictedProcess` tool that runs shell commands in a strict, layered sandbox, coexisting with the existing `process` tool (which remains as the escape hatch).
- **Tier 1** — process-group kill: spawn with `detached: true` so the child is a process-group leader; on timeout signal the whole group with `process.kill(-pid, 'SIGTERM')` then escalate to `SIGKILL` after a grace window.
- **Tier 1** — rlimits via a `prlimit` wrapper (`--cpu`, `--as`, `--nofile`, `--nproc`) to backstop fork bombs, runaway CPU, and memory exhaustion.
- **Tier 2** — Landlock filesystem control via `landlock-js` (write only to the workspace, protect `.git`/`.env`/credentials, call `restrictSelf()` before worker threads) and a config-driven network default-deny/allowlist.
- **Tier 3** — bubblewrap namespace isolation (`--unshare-all --cap-drop ALL --die-with-parent --new-session --unshare-net --seccomp`) when available.
- Every Tier 2/3 primitive degrades gracefully: if `landlock-js`, `bwrap`, or `prlimit` is unavailable or unsupported (the probe showed `landlock_add_rule` returning `EOPNOTSUPP`), the tool skips that layer and reports its effective state rather than crashing.
- Register the tool in `src/tools/index.js` (import, `TOOL_PERMISSIONS`, `TOOL_CLASSIFICATIONS`, `TOOLS`, and the `buildToolConfig` switch).

## Capabilities

### New Capabilities

- `restricted-process-tool`: The `restrictedProcess` tool that runs shell commands under a layered sandbox — process-group kill, rlimits via `prlimit`, Landlock filesystem control, network default-deny/allowlist, and bubblewrap namespace isolation — with graceful degradation when a primitive is unavailable.

### Modified Capabilities

- `unified-process-tool`: The existing `process` tool's requirements are unchanged; this change adds a sibling tool and does not alter the `process` tool's behavior.

## Impact

- **Code**: `src/tools/restrictedProcess/index.js` (new); `src/tools/index.js` (import, `TOOL_PERMISSIONS`, `TOOL_CLASSIFICATIONS`, `TOOLS`, `buildToolConfig` switch).
- **Tests**: `tests/unit/tools/restrictedProcess.test.js` (new); `tests/unit/tool_index.test.js` (registration assertions).
- **Dependencies**: `landlock-js` (optional, dynamically imported); `prlimit` and `bwrap` are system binaries, not npm dependencies.
- **Docs**: `docs/FEATURES.md` tool table.

## Non-goals

- Changing the behavior of the existing `process` tool. It remains the permissive escape hatch.
- Granting the container namespace privileges to enable bubblewrap. The tradeoff (weakening the container's own seccomp boundary) is documented but not implemented here.
- Implementing a full network egress proxy. True default-deny egress requires container netns changes; the tool reports the effective network state.
- Adding a microVM/gVisor layer for host-escape prevention.
