# Tasks

## 1. Implementation

- [x] 1.1 In `src/tools/git/index.js`, modify the `worktree add` case to detect whether the target branch already exists (via `git rev-parse --verify refs/heads/<branch>`) before choosing the `-b` create path, and fall back to the attach path `git worktree add <path> <branch>` when the branch exists. Verify by reading the modified code and confirming the branch-selection logic.

## 2. Tests

- [x] 2.1 Add a regression test that creates a branch, then calls `worktree add` with the default `create` value against that existing branch, and asserts the worktree is created and attached (rather than erroring). Verify by running the test.
- [x] 2.2 Verify the `create: false` attach path still works and the new-branch `create: true` path still creates the branch. Verify by running the relevant tests.

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
