# Tasks

## 1. Core Implementation

- [ ] 1.1 In `src/tools/git/index.js`, add `setWorktreeCwd("")` to the generic `worktree remove` failure path (the `return fail(res, cwd)` branch) so `worktreeCwd` is cleared on any removal failure, and verify the existing `worktree remove` tests still pass.
- [ ] 1.2 In `src/tools/git/index.js`, update the `worktree move` success callback to resolve `input.to` via `path.resolve(cwd, input.to)` and call `setWorktreeCwd(resolvedTo)`, preserving the `{ ok: true, path, to }` return shape, and verify the move path compiles.

## 2. Tests

- [ ] 2.1 Add a unit test in `tests/unit/tools/git-actions.test.js` that a `worktree remove` failing for a generic git error (not "contains modified or untracked files") clears `worktreeCwd`, and verify it passes.
- [ ] 2.2 Add a unit test in `tests/unit/tools/git-actions.test.js` that a successful `worktree move` updates `worktreeCwd` to the resolved new path, and verify it passes.

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
