# Worktree Scoping Rules

> **⚠️ WORKTREE SCOPING RULE (CRITICAL):** Each code block in this skill runs in a **fresh shell invocation**. A `cd` in one block does **NOT** persist to the next. Never assume you are still in the worktree. Every command that touches the worktree (git, openspec, npm) MUST be explicitly scoped to `$WORKTREE_PATH`:

- **Worktree create & remove MUST go through the `git` tool's `worktree` action** (`action: "worktree"`, `sub: "add"` / `sub: "remove"`), never through a raw shell command via the `process` tool. The `git` tool is what sets and clears the worktree-scoped cwd; bypassing it via `process` leaves the cwd pointing at the main repo and every subsequent path resolves wrong.
- **All git operations in the worktree MUST go through the `git` tool** (e.g. `git` tool with `action: "add"`, `action: "commit"`, `action: "push"`, `action: "status"`, `action: "rev-parse"`, `action: "branch"`, `action: "log"`). The git tool resolves the worktree-scoped cwd automatically via `getWorktreeCwd()`. Do NOT use raw shell `git -C "$WORKTREE_PATH"` commands — they bypass the tool's invariant guard and the worktree-scoped cwd resolution.
- For openspec/npm/other tools: prefix with `cd "$WORKTREE_PATH" && <command>`.
- Before any git/openspec/npm command, confirm the target via the git tool: `rev-parse` with `flag: "--show-toplevel"` must print `$WORKTREE_PATH`. If it does not, abort — you are about to operate on the wrong repository.
- **Never** run git write operations against the main repo (`$PROJECT_ROOT`) after the worktree is created. All feature work happens in the worktree only. The git tool's invariant guard enforces this: writes that resolve outside the active worktree are refused.

## Why

The git tool resolves the worktree-scoped cwd automatically. Raw shell `git -C` commands bypass that resolution and the invariant guard, which is how an orphan "initial" root commit and a bare `.git/config` state get introduced. Always route worktree git operations through the `git` tool.
