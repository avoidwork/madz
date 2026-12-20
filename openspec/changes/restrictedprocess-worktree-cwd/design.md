# Design

## Context

See proposal.md - Why. The `restrictedProcess` tool resolves its working directory in three places (`buildBwrapArgs()`, `executeForeground()`, `executeBackground()`) using `getProjectCwd() || config.cwd || process.cwd()`. The git tool already resolves cwd as `getWorktreeCwd() || getProjectCwd() || config.cwd || process.cwd()` (see `src/tools/git/index.js`), and the worktree cwd is set via `setWorktreeCwd()` when the create-feature skill isolates work.

## Goals / Non-Goals

**Goals:**
- Make the `restrictedProcess` tool respect the worktree-scoped cwd so git worktrees are visible to sandboxed commands.
- Mirror the git tool's cwd resolution order.

**Non-Goals:**
- Changing how the worktree cwd is set.
- Changing other path-based tools.

## Decisions

**Prefer `getWorktreeCwd()` in the cwd resolution chain.** Update all three cwd resolution sites in `src/tools/restrictedProcess/index.js` to `getWorktreeCwd() || getProjectCwd() || config.cwd || process.cwd()`, and import `getWorktreeCwd` from `src/workspace/project.js`. This mirrors the git tool's established pattern and ensures the `--bind cwd cwd` and `--chdir cwd` arguments use the worktree path.

- **Alternative considered:** Adding a `cwd` option to the tool's input schema. Rejected because the worktree cwd is already tracked in module state and the git tool uses the same implicit resolution; an explicit option would be redundant and inconsistent.

## Risks / Trade-offs

- [Worktree cwd set but project cwd also set] → `getWorktreeCwd()` takes precedence, which is the intended behavior for worktree-isolated runs. No conflict.

## Migration Plan

No migration. The change only affects cwd resolution when a worktree cwd is set; otherwise behavior is unchanged.

## Open Questions

None.
