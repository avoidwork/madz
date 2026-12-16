# Tasks

## 1. Implement attach-to-existing-branch mode

- [x] 1.1 Update the `worktree add` handler in `src/tools/git/index.js` to consult `input.create` (default true): when `create` is true build `["worktree", "add", "-b", input.branch, input.path]` (+`ref` if present); when `create` is false build `["worktree", "add", input.path, input.branch]` without `-b`. Verify the existing worktree add test still passes.
- [x] 1.2 Update the Zod `superRefine` in `src/tools/git/index.js` so `ref` is only required when `create` is true; `path` and `branch` remain required in both modes. Verify `npm run lint` passes.

## 2. Add test coverage

- [x] 2.1 Add a test in `tests/unit/tools/git-actions.test.js` that creates a branch, attaches a worktree to it with `create: false`, and verifies the worktree cwd is scoped correctly. Verify the new test passes.
- [x] 2.2 Run `npm run test`, `npm run lint`, and `npm run coverage` and verify no regressions.

## Workflow follow-up

- Archive the change after implementation is complete.
- Update the PR title/description and post the audit comment.
