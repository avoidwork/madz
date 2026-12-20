# Proposal

## Why

The `restrictedProcess` tool resolves its working directory as `getProjectCwd() || config.cwd || process.cwd()`, ignoring the worktree-scoped cwd. When the create-feature skill isolates work in a git worktree, the worktree cwd is set via `setWorktreeCwd()`, but restrictedProcess never consults `getWorktreeCwd()` — so commands run against the main project directory, not the worktree. This makes the git worktree invisible to sandboxed commands.

## What Changes

- Wire `getWorktreeCwd()` into the cwd resolution in `buildBwrapArgs()`, `executeForeground()`, and `executeBackground()` in `src/tools/restrictedProcess/index.js`, so the resolution order becomes `getWorktreeCwd() || getProjectCwd() || config.cwd || process.cwd()`.
- Ensure the `--bind cwd cwd` and `--chdir cwd` arguments use the worktree path so the sandbox mounts the correct directory.
- Update the `restricted-process-tool` spec to reflect that the working directory resolves from the worktree-scoped cwd when set.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `restricted-process-tool`: The working-directory resolution requirement is updated to prefer the worktree-scoped cwd when set.

## Impact

- `src/tools/restrictedProcess/index.js` — cwd resolution in three places.
- `openspec/specs/restricted-process-tool/spec.md` — requirement updated.
- No config, API, or dependency changes.

## Non-goals

- Not changing the `process` tool or other path-based tools.
- Not changing how the worktree cwd is set (that is the git tool's responsibility).
