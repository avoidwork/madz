# Tasks

## 1. Implementation

- [ ] 1.1 Modify `buildBwrapArgs()` in `src/tools/restrictedProcess/index.js` so the `--bind` source is `config.appPath` (the main repo root) instead of the resolved cwd, while keeping `--chdir` set to the resolved cwd. Verify the bwrap argument list binds the app root and chdirs to the resolved cwd.

## 2. Tests

- [ ] 2.1 Add a unit test verifying that when the resolved cwd is a git worktree, the bwrap argument list binds `config.appPath` so git can resolve the worktree's git directory. Verify the test passes.
- [ ] 2.2 Add a unit test verifying the bwrap argument list sets `--chdir` to the resolved command cwd. Verify the test passes.
- [ ] 2.3 Add a regression test that runs a git command through `restrictedProcess` in a worktree and confirms it resolves the gitdir and succeeds. Verify the test passes.

## 3. Verification

- [ ] 3.1 Run the restrictedProcess unit tests and confirm they pass.
- [ ] 3.2 Run `npm run lint` and `npm run coverage` in the worktree and confirm no regressions.

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
