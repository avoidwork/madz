# Design

## Context

See proposal.md - Why. The `git` tool's `worktree` case handler in `src/tools/git/index.js` maintains the module-level `worktreeCwd` in `src/workspace/project.js`. Two paths leave it stale: the generic `worktree remove` failure branch (line 1053, `return fail(res, cwd)`) and the `worktree move` success path (lines 1080-1084). The `worktree add` success path (line 1028) already sets it correctly via `setWorktreeCwd(resolvedPath)`.

## Goals / Non-Goals

**Goals:**
- Clear `worktreeCwd` on any `worktree remove` failure, including the generic failure branch.
- Update `worktreeCwd` to the resolved new path on successful `worktree move`.
- Preserve existing return shapes for both operations.

**Non-Goals:**
- No change to `gitImpl`'s cwd resolution order (line 1526).
- No change to `worktree add`, `list`, `prune`, `lock`, or `unlock`.
- No change to `worktreeCwd` on `worktree move` failure.

## Decisions

**Decision 1: Clear `worktreeCwd` in the generic `worktree remove` failure branch.**
The generic failure branch currently returns `fail(res, cwd)` directly. We add `setWorktreeCwd("")` before that return. This mirrors the existing modified/untracked-files branch (line 1046) and the success path (line 1055). Rationale: any removal failure means the worktree is no longer the active target, so subsequent git commands must fall back to `getProjectCwd()`. Alternative considered: leaving it to the caller — rejected because the tool owns the cwd state and must not leak stale state.

**Decision 2: Update `worktreeCwd` on successful `worktree move` via the `run` helper's `onOk` callback.**
Wrap the success return in the `run` helper's `onOk` callback so `setWorktreeCwd(path.resolve(cwd, input.to))` runs before returning `{ ok: true, path: input.path, to: input.to }`. This mirrors the `worktree add` pattern (line 1028), which resolves via `path.resolve(cwd, input.path)`. Rationale: consistent path resolution for relative `to` paths. Alternative considered: resolving in the caller — rejected because `run`'s `onOk` is the established success hook.

**Decision 3: Leave `worktreeCwd` unchanged on `worktree move` failure.**
The `run` helper only invokes `onOk` on success; failures go through `fail`. Since the worktree was not relocated on failure, the cwd should remain pointing at the original path.

## Risks / Trade-offs

- [Clearing `worktreeCwd` on generic remove failure could mask a transient git error] → Mitigation: the error object returned by `fail(res, cwd)` is unchanged; only the cwd state is cleared, which is the correct behavior since the worktree is no longer active.
- [Resolving `input.to` relative to `cwd` could differ from git's own resolution] → Mitigation: `worktree add` already uses the same `path.resolve(cwd, ...)` convention, so behavior is consistent across subcommands.
