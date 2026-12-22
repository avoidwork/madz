# Proposal

## Why

The `git` tool's `worktree add` cannot attach a worktree to an existing branch when `create` is left at its default (`true`). It builds `git worktree add -b <branch> <path> <ref>`, which tells git to create the branch; if that branch already exists, git fails with `fatal: a branch named '<branch>' already exists` and the tool surfaces the raw error instead of falling back to the attach path. This blocks a common workflow — attaching a worktree to a branch that already exists.

## What Changes

- In `src/tools/git/index.js`, the `worktree add` case will detect whether the target branch already exists before choosing the `-b` (create) path.
- If the branch exists, the tool will use the attach path `git worktree add <path> <branch>` (no `-b`), regardless of the `create` flag.
- If the branch does not exist and `create` is true, the tool keeps the existing `-b` create path.
- The `create: false` attach path is unchanged.
- The worktree-scoped cwd is still set correctly after a successful add.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `git-tool`: the "Worktree add creates a new branch" requirement is extended so that `worktree add` attaches to an existing branch when the branch already exists, instead of failing with `a branch named '<branch>' already exists`.

## Impact

- **Code**: `src/tools/git/index.js` — the `worktree add` case and its branch-selection logic.
- **Tests**: A regression test that creates a branch, then calls `worktree add` with the default `create` value against that existing branch, and asserts the worktree is created and attached (rather than erroring). Also verifies the `create: false` path still works.
- **No breaking changes**: existing `create: false` and new-branch `create: true` behavior is preserved.

## Non-goals

- No changes to other git subcommands, the worktree-scoped cwd resolution, or the invariant guard.
- No changes to the `create: false` attach semantics.
