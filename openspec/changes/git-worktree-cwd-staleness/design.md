# Design

## Context

See proposal.md - Why. The `git` tool's `worktree` action manages the module-level `worktreeCwd` in `src/workspace/project.js`, which `gitImpl` resolves at line 1521 via `options.cwd || getWorktreeCwd() || getProjectCwd() || config.cwd || process.cwd()`. Two paths leave it stale: the generic `worktree remove` failure path (line 1048) and the `worktree move` success path (line 1075).

## Goals / Non-Goals

**Goals:**
- Clear `worktreeCwd` on any `worktree remove` failure, not just the "contains modified or untracked files" case.
- Update `worktreeCwd` to the resolved new path on `worktree move`.

**Non-Goals:**
- No change to the `fail()` error shape, `kind`/`hint` fields, or success return shapes.
- No change to `worktree add` behavior.

## Decisions

**Decision 1: Clear `worktreeCwd` in the generic `remove` failure path.**
The generic failure path currently returns `fail(res, cwd)` directly. The fix adds `setWorktreeCwd("")` before delegating to `fail(res, cwd)`, preserving the returned error shape. This mirrors the existing modified-files branch (line 1041) and success path (line 1050).

*Alternative considered:* Wrapping `fail()` to clear the cwd. Rejected because it would couple the generic `fail` helper to worktree concerns; the clear belongs in the `remove` case where the worktree context is known.

**Decision 2: Resolve `worktree move`'s destination relative to `cwd`.**
The `move` success callback resolves `input.to` via `path.resolve(cwd, input.to)` and calls `setWorktreeCwd(resolvedTo)`, consistent with the `add` case (line 1023 uses `path.resolve(cwd, input.path)`). This ensures relative paths are handled consistently.

*Alternative considered:* Using `input.to` verbatim. Rejected because it would diverge from the `add` behavior and leave relative paths unresolved.

## Risks / Trade-offs

- [Clearing `worktreeCwd` on a generic failure could clear it when the worktree still exists] → This is the intended behavior: a failed remove means the worktree is no longer reliably the active target, so subsequent commands should fall back to the project cwd.
- [Resolving `move`'s `to` relative to `cwd` could differ from the path git actually used] → `git worktree move` accepts the same path form; resolving relative to `cwd` matches the `add` precedent and the tool's own cwd resolution.

## Migration Plan

No deployment or migration concerns; this is a runtime behavior fix in a single tool module.

## Open Questions

None.
