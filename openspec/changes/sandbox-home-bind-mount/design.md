# Design

## Context

See proposal.md — Why. The constraint that shapes the approach: `buildBwrapArgs()` in `src/tools/restrictedProcess/index.js` builds the entire bwrap argv from a hardcoded literal list plus two dynamic binds, and never reads `config.sandbox.paths`. That config key feeds `resolvePath()` in `src/sandbox/pathResolver.js`, which is the tool-layer *validation* boundary — every other tool routes through it. The mount layer and the validation layer were never connected, and this design keeps them separate.

## Goals / Non-Goals

**Goals:**
- The `$HOME` the sandbox already exports must resolve to a real directory inside the namespace.
- User and group lookups for the invoking uid must succeed inside the namespace.
- A host missing any of these paths must still produce a working sandbox.

**Non-Goals:**
- Not making `sandbox.paths` drive the mount list. See proposal.md — Non-goals.
- Not reconciling the `/tmp` tmpfs divergence.
- Not changing `src/sandbox/pathResolver.js` or the `git` tool.

## Decisions

**Derive the home path from one source, used by both the env var and the bind.**
The defect exists because the home path appears once as a literal in `--setenv HOME` and is absent everywhere else. Introducing a single resolved value that feeds both the `--setenv` entry and the bind makes the two structurally incapable of drifting. *Alternative considered:* leave the literal and add a matching literal bind. Rejected — it reproduces the exact coupling that caused the bug, one level up.

**Use `--ro-bind-try`, not `--bind`.**
Read-only because the sandbox has no business writing to the user's home. `-try` because a host without that directory must degrade to a smaller sandbox rather than fail to spawn — matching how the existing `/etc/*` entries already behave. *Alternative considered:* `--ro-bind` (strict). Rejected — a missing home would then abort every sandboxed command on the host, a worse failure than the one being fixed.

**Validate the home path through `resolvePath()` before mounting.**
This is the codebase's established boundary for path admission, and it resolves symlinks — so a home directory that is a symlink cannot cause the bind to land on an unintended target. A path that fails validation is skipped, not mounted. *Alternative considered:* push the path raw, as the existing binds do. Rejected — it would be the one mount in the file that bypasses validation, and a mis-built bind list is an authorization bug.

**Bind `/etc/passwd` and `/etc/group` as files, not the directory.**
Binding all of `/etc` would expose considerably more than the fix requires. Both files are world-readable on any Unix host, so the incremental exposure is negligible, but the decision is commented as deliberate. *Alternative considered:* bind `/etc` read-only. Rejected — far broader than needed for uid resolution.

**Keep the mounts outside the `network` branch.**
The `network` flag controls only `--share-net` versus `--unshare-net`. The mount list is orthogonal and stays that way, so the home bind is present in both modes.

**Test `buildBwrapArgs()` as a pure function of its argv output.**
It is already exported, so the mount list can be asserted without spawning anything. Per AGENTS.md section 6.7, no test may exercise the `git` tool or the `worktree` action — worktree tests run from inside a worktree and corrupt the state under test.

## Risks / Trade-offs

- **Mounting home exposes `~/.ssh` private keys to sandboxed commands** → the bind is read-only, the network default-deny is untouched, and the path is validated through the existing resolver rather than pushed raw.
- **A symlinked home could redirect the bind** → `resolvePath()` resolves symlinks before the path is admitted; an out-of-allowlist target is skipped.
- **`$HOME` unset or pointing somewhere unexpected** → the resolved value is guarded; an unusable value omits the bind rather than throwing.
- **Widening the sandbox is a security-relevant change** → the spec requires the bind to be omitted, not forced, when validation fails. Failing closed is the specified behavior.

## Migration Plan

No migration. The change adds binds to an argv list; no option, signature, or config key changes. Rollback is a revert of the commit.