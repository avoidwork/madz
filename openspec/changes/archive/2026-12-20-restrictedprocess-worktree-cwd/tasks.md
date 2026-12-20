# Tasks

## 1. Implementation

- [x] 1.1 Import `getWorktreeCwd` from `src/workspace/project.js` in `src/tools/restrictedProcess/index.js`.
- [x] 1.2 Update the cwd resolution in `buildBwrapArgs()`, `executeForeground()`, and `executeBackground()` to `getWorktreeCwd() || getProjectCwd() || config.cwd || process.cwd()`. Verify by running a command through the `restrictedProcessImpl` code path with a worktree cwd set and confirming it runs in the worktree directory.

## 2. Tests

- [x] 2.1 Add or update a unit test in `tests/unit/tools/restrictedProcess.test.js` asserting that the cwd resolution prefers `getWorktreeCwd()` when set. Verify the test passes.

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
