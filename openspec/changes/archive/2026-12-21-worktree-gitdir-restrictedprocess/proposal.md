# Proposal

## Why

When a git worktree is active, shell commands run through the `restrictedProcess` tool cannot see the worktree's git directory. The bwrap sandbox binds only the resolved cwd, but a worktree's gitdir lives in the main repo's `.git/worktrees/<id>` — outside the bound cwd — so git fails with `fatal: not a git repository`. This breaks downstream operations such as `npm run changelog` (auto-changelog shells out to git) inside a worktree.

## What Changes

- Change the bwrap bind source in `buildBwrapArgs()` from the resolved cwd to `config.appPath` (the main repo root, which holds `.git/worktrees/<id>`).
- Keep the worktree cwd as the `--chdir` target so commands still run in the worktree.
- Preserve the sandbox's filesystem isolation: bind `config.appPath` so the main repo's `.git` is visible, without exposing unrelated paths.
- Update the `restricted-process-tool` spec's bubblewrap requirement to reflect that the app root (not just the cwd) is bound, so git can resolve a worktree's gitdir.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `restricted-process-tool`: the bubblewrap namespace isolation requirement changes so the sandbox binds the application root (`config.appPath`) in addition to the working directory, allowing git to resolve a worktree's gitdir.

## Impact

- `src/tools/restrictedProcess/index.js` — `buildBwrapArgs()` bind/chdir logic.
- `openspec/specs/restricted-process-tool/spec.md` — bubblewrap requirement text.
- No new dependencies. No API surface change. No behavior change for the non-worktree path.

## Non-goals

- Not changing the `git` tool (it already resolves the worktree gitdir via `execFile`).
- Not altering the cwd resolution order (`getWorktreeCwd() || getProjectCwd() || config.cwd || process.cwd()`).
- Not exposing the entire filesystem or unrelated repos into the sandbox.
