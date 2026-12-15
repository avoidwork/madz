---
name: purge-branches
description: Deletes all local git branches except 'main'. Works in any git repository — no npm or package.json dependency.
license: BSD 3-Clause
compatibility: Requires git CLI. Must be run from a git repository root.
metadata:
  agent: coding
---

# Purge Branches

> **⚠️ EXECUTION RULE:** Every code block in this skill is a shell command to **execute**. Do not print them as text, explain them, or treat them as examples — run them directly.

Delete all local branches except `main`. Pure git — no npm, no package.json required.

> **⚠️ GIT TOOL:** All git operations in this skill MUST go through the `git` tool (e.g. `action: "branch"`, `action: "status"`, `action: "checkout"`). The git tool resolves the working directory automatically and enforces safety guards. Do NOT use raw shell `git` commands.

## Pre-flight Check

Check current state and confirm we're not on a branch that will be deleted:

1. **Check current branch** — Invoke the `git` tool with `action: "branch"`, `sub: "list"`, `current: true`.

2. **Handle detached HEAD** — If the current branch is empty, you are in detached HEAD state. Invoke the `git` tool with `action: "checkout"`, `branch: "main"` to switch to main before purging.

3. **Warn if not on main** — If the current branch is not `main`, log a warning: the current branch will be skipped.

4. **Show branches that will be deleted** — Invoke the `git` tool with `action: "branch"`, `sub: "list"`, `all: false`. Filter out `main` and the current branch. Report the count.

If no branches to purge, report and stop.

## Execute

Delete all branches except `main` and the current branch:

For each branch to delete, invoke the `git` tool with `action: "branch"`, `delete: true`, `branch: "<name>"`, `force: true`.

**Handle failure:** If any branch fails to delete (e.g., it's checked out), the loop continues — only successfully deleted branches are counted. Report any failures at the end.

## Report

Invoke the `git` tool with `action: "branch"`, `sub: "list"`, `all: false` to count remaining branches (excluding `main` and the current branch). Report the count.

## Examples

```
User: purge-branches

Agent: Checking current branch: feature/add-auth
Branches that will be deleted:
feature/add-auth
fix/typo-in-readme
chore/update-deps

Total: 3 branches to delete

Deleted: feature/add-auth
Deleted: fix/typo-in-readme
Deleted: chore/update-deps

Purge complete.
Remaining branches: 0
```

## Gotchas

- **The current branch is safe.** The skill only deletes branches other than `main`. If you're on `main`, no branches are deleted.
- **Force delete (`-D`) is used.** Branches that haven't been merged are deleted without checking merge status. Verify you don't need a branch before running.
- **Cannot undo.** Once deleted, local branches are gone. Use `git reflog` to recover if needed, but this is not guaranteed.

---
