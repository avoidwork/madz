# Design

## Context

See proposal.md - Why. The `update-semver` skill's Step 7 runs `npm run changelog` (which is `auto-changelog -p`) inside an isolated git worktree. `auto-changelog`'s `fetchRemote` reads the `origin` remote URL via `git config --get remote.origin.url` and, when it cannot resolve it, emits `Warning: Git remote origin was not found` and produces a near-empty CHANGELOG.md. The worktree is a sibling checkout whose `.git` file points back to the main repo's `.git/worktrees/`, and in the sandboxed execution environment the remote is not reliably resolvable from that context.

## Goals / Non-Goals

**Goals:**
- Make `update-semver`'s changelog generation produce a full changelog regardless of whether the worktree has a resolvable `origin` remote.
- Keep the change confined to the skill's Step 7.

**Non-Goals:**
- Changing the release/bump logic or worktree creation.
- Modifying `auto-changelog` or its configuration.

## Decisions

**Decision: Pass explicit URL templates to `auto-changelog` via `--commit-url`, `--issue-url`, `--merge-url`, and `--compare-url`.**

`auto-changelog`'s `getRemote` returns link-builder functions derived from the remote URL. When the remote is unresolvable, it returns `null` link builders (and warns). However, `getOverrides` (from `--commit-url`/`--issue-url`/`--merge-url`/`--compare-url`) are applied on top of the result, so supplying all four URL templates makes the changelog fully populated without any dependency on the git remote. This is the most robust option because it does not depend on the worktree's git config being resolvable at all.

The URL templates are derived from the repository's `origin` remote URL (already captured as `GH_REPO` in Step 1), so the skill remains repository-agnostic and does not hardcode `avoidwork/madz`.

**Alternatives considered:**
1. *Configure the remote in the worktree* (`git remote add origin <url>`) before running `auto-changelog`. Rejected: it mutates the worktree's git config and still depends on the remote being resolvable in the sandboxed environment, which is the root cause.
2. *Run changelog against the main repo and copy the result into the worktree.* Rejected: it couples the release work to the main checkout and complicates the worktree isolation contract.
3. *Pass URL templates (chosen).* Independent of git remote resolution, deterministic, and confined to the changelog invocation.

## Risks / Trade-offs

- [URL templates must match the repository's host and path] → Derive them from `GH_REPO` (the parsed `origin` remote), so they always match the actual repository.
- [The `--compare-url` template uses `{from}`/`{to}` placeholders] → `auto-changelog`'s `getOverrides` substitutes these; verified against the installed `auto-changelog` source (`src/remote.js`).
