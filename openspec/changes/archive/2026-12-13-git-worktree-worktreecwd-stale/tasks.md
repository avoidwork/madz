# Tasks

## 1. Fix worktreeCwd staleness in the git tool

- [ ] 1.1 In `src/tools/git/index.js`, clear `worktreeCwd` on the generic `worktree remove` failure branch (before `return fail(res, cwd)`) and verify the existing dirty-file and success branches are unchanged
- [ ] 1.2 In `src/tools/git/index.js`, update `worktreeCwd` to `path.resolve(cwd, input.to)` in the `worktree move` success callback and verify the success result shape is preserved
- [ ] 1.3 Add a test in `tests/unit/tools/git-actions.test.js` that a `worktree remove` failing for a non-dirty reason (nonexistent path) leaves `getWorktreeCwd()` as `""`, and verify it passes
- [ ] 1.4 Add a test in `tests/unit/tools/git-actions.test.js` that a successful `worktree move` updates `getWorktreeCwd()` to the resolved new path, and verify it passes
- [ ] 1.5 Run the git tool tests and `npm run lint` and verify they pass
