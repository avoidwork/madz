# Design

## Context

See proposal.md - Why. The `worktree add` case in `src/tools/git/index.js` selects the git command based solely on the `create` flag: `create !== false` builds `git worktree add -b <branch> <path> <ref>`, and `create === false` builds `git worktree add <path> <branch>`. When the branch already exists and `create` defaults to `true`, git rejects the `-b` operation with `fatal: a branch named '<branch>' already exists`.

## Goals / Non-Goals

- **Goal**: Make `worktree add` attach to an existing branch when the branch already exists, regardless of the `create` flag.
- **Non-goal**: No changes to other git subcommands, the worktree-scoped cwd resolution, or the invariant guard.

## Decisions

### Detect existing branch before choosing the `-b` path

Before building the args, check whether the target branch already exists using `git rev-parse --verify refs/heads/<branch>`. If it resolves (exit 0), the branch exists and the tool uses the attach path `git worktree add <path> <branch>` (no `-b`), regardless of `create`. If it does not resolve and `create` is true, keep the `-b` create path.

- **Alternative considered**: `git show-ref --verify refs/heads/<branch>`. Equivalent; `rev-parse --verify` is used elsewhere in the tool and is sufficient.
- **Alternative considered**: Attempt the `-b` path and fall back on the `a branch named ... already exists` error. Rejected because it would run a failing git command and rely on error-string matching; a proactive existence check is cleaner and avoids the failed invocation.

### Keep the worktree-scoped cwd set

The existing `worktreeAddWithRetry` callback already calls `setWorktreeCwd(resolvedPath)` on success. The fallback path reuses the same callback, so the worktree-scoped cwd is set correctly for both the create and attach paths.

## Risks / Trade-offs

- [Risk] The existence check adds one `git rev-parse` call per `worktree add`. → Mitigation: negligible cost; it is a single local ref lookup.
- [Risk] A branch that exists only on the remote (not locally) would not be detected. → Mitigation: this matches git's own semantics — `git worktree add <path> <branch>` requires a local branch; a remote-only branch would fail regardless. Out of scope.

## Migration Plan

No deployment or rollback concerns — this is a tool-layer behavior change shipped with the code.

## Open Questions

None.
