# Design

## Context

See proposal.md - Why. This is a documentation-only change to two agent skill markdown files (`.skills/update-semver/SKILL.md` and `.skills/scan-issues/SKILL.md`) to align them with the worktree-scoping contract defined in `.skills/create-feature/SKILL.md` lines 14-18. No runtime code, tests, or build artifacts are affected.

## Goals / Non-Goals

**Goals:**
- Every command that touches a worktree in `update-semver` and `scan-issues` is explicitly scoped to `$WORKTREE_PATH` (`git -C "$WORKTREE_PATH"` for git, `cd "$WORKTREE_PATH" &&` for openspec/npm).
- The fresh-shell scoping rule is documented in each skill's header.
- A target-confirmation guard (`git -C "$WORKTREE_PATH" rev-parse --show-toplevel` must print `$WORKTREE_PATH`) precedes worktree-touching commands.
- The worktree is always the target regardless of shell persistence.

**Non-Goals:**
- Not changing the release/bump logic in `update-semver`.
- Not changing the issue-scanning, recovery, or auto-merge gating in `scan-issues`.
- Not modifying `create-feature` (the reference).

## Decisions

- **Scope pre-worktree commands to `$PROJECT_ROOT`, not `$WORKTREE_PATH`.** In `update-semver` Step 1, the "Only checkout main" block (`git branch --show-current`, `git fetch`, `git checkout main`, `git pull`, `git status --porcelain`) runs before the worktree exists and must target the main repo. In `scan-issues` section 7, the worktree-creation commands (`git fetch`, `git worktree add`) also target `$PROJECT_ROOT`. Alternative considered: leaving them unscoped — rejected because it reintroduces the same ambiguity the change is fixing.
- **Scope worktree-touching commands to `$WORKTREE_PATH`.** In `update-semver`, `git worktree add` (line 82) is scoped to `$PROJECT_ROOT` (it creates the worktree from main), while `git checkout -b "$BRANCH"` (line 110) and all subsequent git commands are scoped to `$WORKTREE_PATH`. In `scan-issues` section 7, `git merge`, `git commit`, `git push` are scoped to `$WORKTREE_PATH`, and the cleanup `git worktree remove` is scoped to `$PROJECT_ROOT`.
- **Replace bare `cd "$WORKTREE_PATH"` blocks with explicit per-command scoping.** The bare `cd` implies persistence across code blocks, which the fresh-shell rule explicitly denies. Alternative considered: keeping the `cd` and adding a note — rejected because it leaves the footgun in place.
- **`skip_specs: true`.** This is a tooling/docs change with no runtime behavior change, so no spec deltas are created. The existing `skills-*` specs cover `src/skills/` runtime behavior, not `.skills/` agent skill markdown.

## Risks / Trade-offs

- [Accidentally re-scoping the main-repo commands in `scan-issues` section 4 step 6] → Those commands (`git checkout main`, `git pull origin main`) intentionally target the main checkout, not a worktree; they are left unscoped to `$WORKTREE_PATH` and documented as such.
- [Inconsistent scoping across the two files] → Both files use the identical `WORKTREE SCOPING RULE` header note and the same `git -C "$WORKTREE_PATH"` / `cd "$WORKTREE_PATH" &&` convention, mirroring `create-feature`.
