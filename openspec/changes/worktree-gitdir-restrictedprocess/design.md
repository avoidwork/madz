# Design

## Context

See proposal.md - Why. The `restrictedProcess` tool builds a bwrap sandbox in `buildBwrapArgs()` that binds only the resolved cwd (`--bind cwd cwd`, `--chdir cwd`). When a worktree is active, the resolved cwd is the worktree path, but git's repository metadata lives in the main repo's `.git/worktrees/<id>` — outside the bound cwd — so git fails with `fatal: not a git repository`.

## Goals / Non-Goals

**Goals:**
- Make git commands run through `restrictedProcess` succeed inside a worktree by binding the application root (`config.appPath`) into the bwrap sandbox.
- Keep the command's working directory set to the resolved cwd (the worktree), so relative operations behave correctly.

**Non-Goals:**
- Not changing the `git` tool (it already resolves the worktree gitdir via `execFile`).
- Not altering the cwd resolution order.
- Not exposing unrelated paths or repos into the sandbox.

## Decisions

**Decision: Bind `config.appPath` (the main repo root) in addition to the resolved cwd.**

The worktree's gitdir is `<config.appPath>/.git/worktrees/<id>`. Binding `config.appPath` makes the main repo (including `.git`) visible inside the sandbox, so git can resolve the worktree's repository metadata. The resolved cwd (the worktree) is also bound so the command's working files remain accessible — the worktree is a sibling of the app root, not a subdirectory, so binding the app root alone does not expose the worktree.

- **Alternative considered:** Bind only the gitdir (`<appPath>/.git/worktrees/<id>`). Rejected because git also needs the common git dir (`<appPath>/.git`) for shared objects/refs, and the worktree's `.git` file references the gitdir path — binding just the gitdir is fragile and incomplete.
- **Alternative considered:** Derive the gitdir dynamically via `git rev-parse --git-dir`. Rejected because that requires running git before the sandbox exists, and the app root bind is simpler and covers the common-dir case.
- **Alternative considered:** Bind only the app root and drop the worktree bind. Rejected because the worktree is a sibling of the app root, so its files would not be visible to the command.

**Decision: Keep `--chdir` set to the resolved cwd.**

The command must run from the worktree (or project cwd), not from the app root. The `--bind` sources and the `--chdir` target are now distinct: bind the app root and the resolved cwd, chdir to the resolved cwd.

## Risks / Trade-offs

- [Binding the whole app root exposes the main repo's `.git` to the sandbox] → Mitigation: this is the same exposure the `git` tool already has (it runs `execFile` against the main repo). The sandbox still keeps the rest of the filesystem read-only; only the app root is writable-bound. No new credentials are introduced.
- [A command could write to the main repo's working tree through the app-root bind] → Mitigation: `--chdir` keeps the command rooted in the worktree; the app-root bind is read/write but the command's relative operations resolve against the worktree. This matches the existing behavior for the non-worktree path, where the project cwd is the app root.

## Migration Plan

No migration. The change is contained to `buildBwrapArgs()` in `src/tools/restrictedProcess/index.js`. Rollback is a revert of the bind source change.

## Open Questions

None.
