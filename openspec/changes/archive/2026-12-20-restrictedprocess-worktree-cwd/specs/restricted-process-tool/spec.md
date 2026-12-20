# Spec Delta

## MODIFIED Requirements

### Requirement: Working directory resolution from active project cwd
The system SHALL resolve the `restrictedProcess` tool's working directory when spawning commands, preferring the worktree-scoped cwd when set, with the resolution order `getWorktreeCwd() || getProjectCwd() || config.cwd || process.cwd()`.

#### Scenario: Working directory resolved
- **WHEN** a command is executed through the `restrictedProcess` tool
- **THEN** the command runs in the active project cwd

#### Scenario: Worktree cwd takes precedence
- **WHEN** a worktree-scoped cwd is set via `setWorktreeCwd()` and a command is executed through the `restrictedProcess` tool
- **THEN** the command runs in the worktree-scoped cwd
