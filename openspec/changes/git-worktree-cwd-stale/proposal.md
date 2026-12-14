# Proposal

## Why

The `git` tool's `worktree` action maintains a module-level `worktreeCwd` that records the active worktree directory. Two code paths leave it stale: `worktree remove` does not clear it on the generic failure path, and `worktree move` does not update it to the new path. This causes subsequent git commands to target a removed or relocated worktree directory, producing confusing errors and incorrect scoping.

## What Changes

- On any `worktree remove` failure, clear `worktreeCwd` so subsequent git commands fall back to the active project cwd.
- On successful `worktree move`, update `worktreeCwd` to the resolved new path so subsequent git commands target the relocated worktree.
- Preserve the existing return shapes for both operations.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `git-tool`: The "Working directory resolution from active project cwd" requirement is extended so that `worktree remove` clears the worktree-scoped cwd on the generic failure path (not just the modified/untracked-files path), and so that `worktree move` updates the worktree-scoped cwd to the new path on success.

## Impact

- `src/tools/git/index.js` — the `worktree` case handler (`remove` generic failure branch and `move` success path).
- `src/workspace/project.js` — unchanged; `setWorktreeCwd`/`getWorktreeCwd` already exported.
- Tests in `tests/unit/tools/git/` covering `worktree remove` failure and `worktree move`.

## Non-goals

- No change to `gitImpl`'s cwd resolution order.
- No change to `worktree add`, `list`, `prune`, `lock`, or `unlock` behavior.
- No change to the `worktreeCwd` semantics on `worktree move` failure (the worktree was not relocated, so the cwd is left unchanged).
