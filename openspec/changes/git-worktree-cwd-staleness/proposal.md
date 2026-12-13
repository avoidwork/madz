# Proposal

## Why

The `git` tool's `worktree` action leaves the module-level `worktreeCwd` in a stale state in two cases: a `worktree remove` that fails for a reason other than "contains modified or untracked files" does not clear it, and a `worktree move` never updates it to the new path. When `worktreeCwd` points at a directory that is no longer the active worktree, subsequent git commands target the wrong location.

## What Changes

- On any `worktree remove` failure, clear `worktreeCwd` so subsequent git commands do not target a directory that is no longer the active worktree.
- On `worktree move`, update `worktreeCwd` to the resolved new path so subsequent git commands target the relocated worktree.
- Add unit tests covering both cases.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `git-tool`: The "Working directory resolution from active project cwd" requirement is updated so that `worktree remove` clears the worktree-scoped cwd on any failure (not only the modified-files case), and `worktree move` updates the worktree-scoped cwd to the new path.

## Impact

- `src/tools/git/index.js` — the `worktree` action's `remove` and `move` cases.
- `tests/unit/tools/git-actions.test.js` — new tests for both cases.

## Non-goals

- No change to the `fail()` error shape, `kind`/`hint` fields, or success return shapes.
- No change to the `worktree add` behavior.
