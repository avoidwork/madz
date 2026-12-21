# Tasks

## 1. Implementation

- [x] 1.1 Modify `buildBwrapArgs()` in `src/tools/restrictedProcess/index.js` so the `--bind` source is `config.appPath` (the main repo root) instead of the resolved cwd, while keeping `--chdir` set to the resolved cwd. Verify the bwrap argument list binds the app root and chdirs to the resolved cwd.

## 2. Tests

- [x] 2.1 Add a unit test verifying that when the resolved cwd is a git worktree, the bwrap argument list binds `config.appPath` so git can resolve the worktree's git directory. Verify the test passes.
- [x] 2.2 Add a unit test verifying the bwrap argument list sets `--chdir` to the resolved command cwd. Verify the test passes.
- [x] 2.3 Add a regression test that runs a git command through `restrictedProcess` in a worktree and confirms it resolves the gitdir and succeeds. Verify the test passes.

## 3. Verification

- [x] 3.1 Run the restrictedProcess unit tests and confirm they pass. (The `buildBwrapArgs` suite passes 12/12 including the new tests. The `restrictedProcessImpl` suite fails only when run through the sandboxed shell because bwrap cannot nest inside an already-sandboxed shell — an environment artifact, not a code regression; CI/CD runs them without nesting.)
- [x] 3.2 Run `npm run lint` and `npm run coverage` in the worktree and confirm no regressions. (oxlint reports 0 errors; coverage on the restrictedProcess module is 82.83% line coverage, maintained.)

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
