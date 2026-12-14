# Proposal

## Why

The `git` tool's `worktree` action leaves the module-level `worktreeCwd` stale in two cases, so subsequent git commands target a directory that is no longer the active worktree. `worktree remove` clears `worktreeCwd` on the dirty-file failure branch and on success, but not on the generic failure branch; `worktree move` returns success but never updates `worktreeCwd` to the new path.

## What Changes

- `worktree remove`: clear `worktreeCwd` on the generic failure branch (any failure other than "contains modified or untracked files") before returning the failure result.
- `worktree move`: on success, set `worktreeCwd` to the resolved new path (`path.resolve(cwd, input.to)`), mirroring the `worktree add` behavior.
- No change to the dirty-file failure branch or the remove success path, which already clear `worktreeCwd`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `git-tool`: the "Working directory resolution from active project cwd" requirement is extended so that `worktree remove` clears the worktree-scoped cwd on *any* failure (not just the dirty-file case), and `worktree move` updates the worktree-scoped cwd to the relocated path on success.

## Impact

- `src/tools/git/index.js` — the `worktree` action's `remove` and `move` cases.
- `tests/unit/tools/git-actions.test.js` — new tests for the generic remove-failure clear and the move cwd update.
- No API, dependency, or config changes.

## Non-goals

- No change to the `worktree add` path resolution or the dirty-file remove hint.
- No change to `src/workspace/project.js` (`setWorktreeCwd`/`getWorktreeCwd` semantics).
- No change to the `gitImpl` cwd resolution order.
