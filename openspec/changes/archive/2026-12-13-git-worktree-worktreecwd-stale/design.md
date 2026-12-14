# Design

## Context

See proposal.md - Why. The `git` tool's `worktree` action maintains a module-level `worktreeCwd` (in `src/workspace/project.js`) that scopes subsequent git commands to the active worktree. Two code paths leave it stale: the generic failure branch of `worktree remove` and the success path of `worktree move`. The existing dirty-file failure branch and the remove success path already clear it correctly.

## Goals / Non-Goals

**Goals:**
- Clear `worktreeCwd` on any `worktree remove` failure, not just the dirty-file case.
- Update `worktreeCwd` to the relocated path on successful `worktree move`.

**Non-Goals:**
- No change to `worktree add` path resolution.
- No change to the dirty-file remove hint or the remove success path.
- No change to `src/workspace/project.js` or the `gitImpl` cwd resolution order.

## Decisions

**Decision 1: Clear `worktreeCwd` in the generic remove failure branch.**
The `remove` case calls `runGit` directly (not the `run` helper) so it can branch on the dirty-file stderr. On the generic failure branch (`return fail(res, cwd)`), call `setWorktreeCwd("")` before returning. This mirrors the dirty-file branch, which already clears it. Alternative considered: routing the generic failure through a shared clear helper — rejected as unnecessary indirection for a two-line change.

**Decision 2: Update `worktreeCwd` in the `move` success callback.**
The `move` case uses the `run` helper, whose `onOk` callback runs only on success. Add `setWorktreeCwd(path.resolve(cwd, input.to))` inside that callback, mirroring `worktree add`'s `setWorktreeCwd(path.resolve(cwd, input.path))`. Resolving against `cwd` handles relative `to` paths consistently with `add`. Alternative considered: resolving against the current `worktreeCwd` — rejected because `cwd` is the canonical base used elsewhere and `input.to` is a path relative to the invocation directory.

## Risks / Trade-offs

- [A `worktree move` with a relative `to` that resolves differently than expected] → Mitigation: resolve against `cwd`, consistent with `worktree add`; the existing `move` success result already returns the raw `to` for the caller to inspect.
- [Clearing `worktreeCwd` on a generic remove failure could mask a still-valid worktree] → Mitigation: a failed remove means the worktree was not removed, but the failure is non-recoverable in the tool's model; clearing is the safe default so subsequent commands fall back to the project cwd rather than a possibly-invalid path.
