# Spec Delta

## MODIFIED Requirements

### Requirement: Worktree add creates a new branch

The system SHALL support creating a new branch and linking a worktree to it via `git worktree add -b <branch> <path> <ref>` when `path`, `branch`, and `ref` are set. The `worktree add` action SHALL require `path` and `branch`. When the `create` flag is `true` (the default), the system SHALL require `ref` and create a new branch via `-b`. When the `create` flag is `false`, the system SHALL attach the worktree to the existing branch named by `branch` via `git worktree add <path> <branch>` without `-b`, and `ref` SHALL NOT be required.

#### Scenario: New branch worktree add is preserved

- **WHEN** the `git` tool is called with `action: "worktree"`, `sub: "add"`, a `path`, a `branch`, and a `ref`
- **THEN** the system runs `git worktree add -b <branch> <path> <ref>` and returns `{ ok: true, path, branch, ref }`

#### Scenario: Attach worktree to an existing branch

- **WHEN** the `git` tool is called with `action: "worktree"`, `sub: "add"`, a `path`, a `branch`, and `create: false`
- **THEN** the system runs `git worktree add <path> <branch>` without `-b`, attaches the worktree to the existing branch, and returns `{ ok: true, path, branch }`

#### Scenario: Attach to existing branch does not require a ref

- **WHEN** the `git` tool is called with `action: "worktree"`, `sub: "add"`, a `path`, a `branch`, and `create: false` without a `ref`
- **THEN** the system accepts the call and attaches the worktree to the existing branch without requiring a `ref`
