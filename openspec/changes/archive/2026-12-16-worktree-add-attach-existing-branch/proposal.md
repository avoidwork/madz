# Proposal

## Why

The git tool's `worktree add` action always creates a new branch (`git worktree add -b <branch> <path>`), so there is no way to attach a worktree to an existing branch. This blocks the agent from resuming work on a branch that already exists — it can only ever create fresh branches.

## What Changes

- Add an attach-to-existing-branch mode to `worktree add` by reusing the existing `create` boolean field.
- When `create` is `true` (default), preserve current behavior: `git worktree add -b <branch> <path> [<ref>]`.
- When `create` is `false`, build `git worktree add <path> <branch>` (no `-b`), attaching the worktree to the existing branch.
- Relax the Zod `superRefine` so `ref` is only required when `create` is `true`; `path` and `branch` remain required in both modes.

## Capabilities

### New Capabilities

- None.

### Modified Capabilities

- `git-tool`: The "Worktree add creates a new branch" requirement is extended so `worktree add` can also attach to an existing branch via the `create` flag, while preserving the create-new-branch default.

## Impact

- `src/tools/git/index.js` — `worktree` handler `add` case and the Zod schema `superRefine`.
- `tests/unit/tools/git-actions.test.js` — add a test for attaching to an existing branch with `create: false`.

## Non-goals

- No changes to `worktree remove`, `worktree list`, or `worktree move`.
- No CLI changes or new schema fields — the existing `create` field is reused.
- No changes to other git actions.
