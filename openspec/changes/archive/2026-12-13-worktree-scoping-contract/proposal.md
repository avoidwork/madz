# Proposal

## Why

The `update-semver` and `scan-issues` skills create isolated git worktrees but do not follow the worktree-scoping contract that `create-feature` defines. `create-feature` documents (in `.skills/create-feature/SKILL.md` lines 14-18) that each code block runs in a fresh shell, `cd` does not persist, and every worktree command must be explicitly scoped to `$WORKTREE_PATH`. `update-semver` and `scan-issues` instead run bare `git` commands after a `cd "$WORKTREE_PATH"`, so they can silently target the main checkout instead of the worktree.

## What Changes

- Add a `WORKTREE SCOPING RULE` note to the header of `.skills/update-semver/SKILL.md` and `.skills/scan-issues/SKILL.md`, documenting the fresh-shell rule and the `git -C "$WORKTREE_PATH"` / `cd "$WORKTREE_PATH" &&` scoping convention.
- `.skills/update-semver/SKILL.md`: scope the pre-worktree git commands in Step 1 to `$PROJECT_ROOT`; scope `git worktree add` (line 82) to `$PROJECT_ROOT`; replace the bare `cd "$WORKTREE_PATH"` (line 98) with explicit scoping; scope `git checkout -b "$BRANCH"` (line 110) to `$WORKTREE_PATH`; scope the cleanup `git worktree remove` to `$PROJECT_ROOT`.
- `.skills/scan-issues/SKILL.md`: scope the section 7 worktree-creation commands (`git fetch`, `git worktree add`) to `$PROJECT_ROOT`; replace the bare `cd "$WORKTREE_PATH"` (lines 281-282) with explicit scoping; scope `git merge` (line 286), `git commit`/`git push` (lines 296-297) to `$WORKTREE_PATH`; scope the cleanup `git worktree remove` (line 309) to `$PROJECT_ROOT`.
- Add a target-confirmation guard (`git -C "$WORKTREE_PATH" rev-parse --show-toplevel` must print `$WORKTREE_PATH`) before any git/openspec/npm command in both skills.

## Capabilities

### New Capabilities

None. This is a tooling/docs change to agent skill markdown files with no runtime behavior change, so `skip_specs: true` is set in `.openspec.yaml`.

### Modified Capabilities

None.

## Impact

- Affected files: `.skills/update-semver/SKILL.md`, `.skills/scan-issues/SKILL.md`.
- No runtime code, tests, build artifacts, or dependencies change.
- `create-feature` is the reference and is not weakened.

## Non-goals

- Not changing the release/bump logic in `update-semver`.
- Not changing the issue-scanning, recovery, or auto-merge gating in `scan-issues`.
- Not modifying `create-feature`.
