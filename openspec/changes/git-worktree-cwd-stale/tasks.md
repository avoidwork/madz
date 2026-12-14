# Tasks

## 1. Fix worktree remove generic failure cwd

- [ ] 1.1 In `src/tools/git/index.js`, in the `worktree remove` case, add `setWorktreeCwd("")` before the generic failure branch `return fail(res, cwd)` so any removal failure clears the worktree-scoped cwd. Verify by running `node --test tests/unit/tools/git-actions.test.js` and confirming the existing "worktree remove failure restores the git tool cwd" test passes.

## 2. Fix worktree move cwd update

- [ ] 2.1 In `src/tools/git/index.js`, in the `worktree move` case, wrap the success return in the `run` helper's `onOk` callback and call `setWorktreeCwd(path.resolve(cwd, input.to))` before returning `{ ok: true, path: input.path, to: input.to }`. Verify by running `node --test tests/unit/tools/git-actions.test.js` and confirming the new "worktree move updates the git tool cwd" test passes.

## 3. Add tests for the new cwd behavior

- [ ] 3.1 Add a test in `tests/unit/tools/git-actions.test.js` that verifies `worktree move` updates `getWorktreeCwd()` to the resolved new path on success. Verify by running `node --test tests/unit/tools/git-actions.test.js` and confirming the test passes.
- [ ] 3.2 Add a test in `tests/unit/tools/git-actions.test.js` that verifies `worktree remove` clears `getWorktreeCwd()` on a generic (non-modified-files) failure. Verify by running `node --test tests/unit/tools/git-actions.test.js` and confirming the test passes.

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
