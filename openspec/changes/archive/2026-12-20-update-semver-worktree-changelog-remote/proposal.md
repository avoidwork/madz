# Proposal

## Why

The `update-semver` skill runs `npm run changelog` (which is `auto-changelog -p`) inside an isolated git worktree. `auto-changelog` resolves the repository's compare and PR reference links by reading the `origin` git remote via `git config --get remote.origin.url`. When run in a worktree where the remote is not resolvable, it emits `Warning: Git remote origin was not found` and writes a near-empty CHANGELOG.md (only the header and a version heading, no entries). The release changelog is therefore broken whenever the skill runs from a worktree.

## What Changes

- Modify `.skills/update-semver/SKILL.md` Step 7 so the changelog generation does not depend on the worktree's git remote.
- Pass the repository's commit, issue, merge, and compare URL templates explicitly to `auto-changelog` via `--commit-url`, `--issue-url`, `--merge-url`, and `--compare-url`, derived from the repository's `origin` remote URL.
- This makes changelog generation deterministic and independent of whether the worktree has a resolvable `origin` remote.

## Capabilities

This is a tooling/documentation change to an agent skill file (`.skills/update-semver/SKILL.md`). It does not change the application's runtime behavior, so no spec-level behavior changes.

### New Capabilities

None.

### Modified Capabilities

None.

## Impact

- **Affected file**: `.skills/update-semver/SKILL.md` (Step 7).
- **Dependencies**: `auto-changelog` (already a dev dependency, invoked via the `changelog` npm script).
- **No runtime code, tests, or build artifacts affected.**

## Non-goals

- Not changing the release/bump logic in `update-semver`.
- Not changing how the worktree is created or scoped.
- Not modifying `auto-changelog` itself or its configuration.
