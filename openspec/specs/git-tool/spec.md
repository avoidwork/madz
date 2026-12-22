# git-tool Specification

## Purpose
TBD - created by archiving change add-git-tool. Update Purpose after archive.

## Requirements

### Requirement: First-class git tool with action-based routing
The system SHALL provide a single `git` tool that wraps common git operations through an `action` parameter. The tool SHALL support the following actions: `status`, `diff`, `log`, `branch`, `add`, `commit`, `push`, `checkout`, `merge`, `rebase`, `stash`, `show`, `tag`.

#### Scenario: Status action returns structured state
- **WHEN** the `git` tool is called with `action: "status"`
- **THEN** the system returns structured JSON with `ok`, `branch`, `changes`, `ahead`, and `behind`

#### Scenario: Diff action returns structured diff
- **WHEN** the `git` tool is called with `action: "diff"`
- **THEN** the system returns structured JSON with `ok`, `files`, `additions`, and `deletions`

#### Scenario: Log action returns commit history
- **WHEN** the `git` tool is called with `action: "log"`
- **THEN** the system returns structured JSON with `ok` and `commits`

#### Scenario: Branch action returns branches
- **WHEN** the `git` tool is called with `action: "branch"`
- **THEN** the system returns structured JSON with `ok`, `branches`, and `current`

#### Scenario: Add action stages files
- **WHEN** the `git` tool is called with `action: "add"` and a `path`
- **THEN** the system stages the file and returns structured JSON with `ok` and `files`

#### Scenario: Commit action creates a commit
- **WHEN** the `git` tool is called with `action: "commit"` and a `message`
- **THEN** the system creates a commit and returns structured JSON with `ok`, `hash`, and `message`

#### Scenario: Push action pushes to remote
- **WHEN** the `git` tool is called with `action: "push"` and a `remote`
- **THEN** the system pushes and returns structured JSON with `ok`, `remote`, and `branch`

#### Scenario: Checkout action switches branches
- **WHEN** the `git` tool is called with `action: "checkout"` and a `branch`
- **THEN** the system switches branches and returns structured JSON with `ok` and `branch`

#### Scenario: Merge action merges a branch
- **WHEN** the `git` tool is called with `action: "merge"` and a `branch`
- **THEN** the system merges and returns structured JSON with `ok` and `branch`

#### Scenario: Rebase action rebases onto a branch
- **WHEN** the `git` tool is called with `action: "rebase"` and a `branch`
- **THEN** the system rebases and returns structured JSON with `ok` and `branch`

#### Scenario: Stash action stashes changes
- **WHEN** the `git` tool is called with `action: "stash"`
- **THEN** the system stashes changes and returns structured JSON with `ok`

#### Scenario: Show action shows a ref
- **WHEN** the `git` tool is called with `action: "show"` and a `ref`
- **THEN** the system shows the ref and returns structured JSON with `ok`, `ref`, and `output`

#### Scenario: Tag action lists tags
- **WHEN** the `git` tool is called with `action: "tag"`
- **THEN** the system lists tags and returns structured JSON with `ok` and `tags`

### Requirement: Input validation via Zod schema
The system SHALL validate all inputs using a Zod schema. The `action` parameter SHALL be restricted to the enum values: `status`, `diff`, `log`, `branch`, `add`, `commit`, `push`, `checkout`, `merge`, `rebase`, `stash`, `show`, `tag`. Action-specific params (`path`, `message`, `branch`, `remote`, `ref`, `force`) SHALL be optional and validated.

#### Scenario: Invalid action rejected
- **WHEN** the `git` tool is called with `action: "invalid"`
- **THEN** the system returns a Zod validation error

#### Scenario: Missing action rejected
- **WHEN** the `git` tool is called without an `action`
- **THEN** the system returns a Zod validation error

### Requirement: Guardrails against destructive operations
The system SHALL enforce a whitelist of safe subcommands and reject destructive operations unless a `force: true` flag is passed and the command is explicitly allowed. Destructive operations (`push --force`, `reset --hard`, `clean -fdx`, `rebase` without explicit opt-in) SHALL be rejected. The system SHALL never pass arbitrary command strings to `sh -c`.

#### Scenario: Push with force rejected without force flag
- **WHEN** the `git` tool is called with `action: "push"` and `force: true` is not set
- **THEN** the system rejects the operation with a structured error

#### Scenario: Rebase rejected without explicit opt-in
- **WHEN** the `git` tool is called with `action: "rebase"` and no explicit opt-in flag
- **THEN** the system rejects the operation with a structured error

#### Scenario: Reset hard rejected
- **WHEN** the `git` tool is called with `action: "reset"` and `--hard`
- **THEN** the system rejects the operation with a structured error

#### Scenario: Clean rejected
- **WHEN** the `git` tool is called with `action: "clean"` and `-fdx`
- **THEN** the system rejects the operation with a structured error

### Requirement: Execution via execFile with arg array
The system SHALL execute git commands using `execFile("git", [args])` so args are passed as an array and never interpreted by a shell. The system SHALL NOT use `spawn("sh", ["-c", command])` or any shell interpolation.

#### Scenario: Args passed as array
- **WHEN** the `git` tool executes any action
- **THEN** the system passes args as an array to `execFile("git", [args])` and never constructs a shell command string

### Requirement: Structured error output
The system SHALL return structured JSON for errors, with `ok: false` and an `error` string, for all failure cases (not a git repo, unknown action, destructive command rejected, git command failure).

#### Scenario: Not a git repo returns error
- **WHEN** the `git` tool is called in a directory that is not a git repository
- **THEN** the system returns `{ ok: false, error }`

#### Scenario: Unknown action returns error
- **WHEN** the `git` tool is called with an unknown action
- **THEN** the system returns `{ ok: false, error }`

#### Scenario: Git command failure returns error
- **WHEN** a git command fails (e.g., branch does not exist)
- **THEN** the system returns `{ ok: false, error }`

### Requirement: Working directory resolution from active project cwd

The system SHALL resolve the git tool's working directory from the active project cwd via `getProjectCwd()` from `src/workspace/project.js` when no explicit `options.cwd` is provided. The resolution order SHALL be `options.cwd || getWorktreeCwd() || getProjectCwd() || config.cwd || process.cwd()`. The `path` parameter SHALL remain a pathspec and SHALL NOT change the run directory. The `options.cwd` override is a direct-call-only mechanism: the LangChain `tool()` wrapper passes `RunnableConfig` as `options`, which never contains `cwd`, so production calls always resolve via `getWorktreeCwd() || getProjectCwd() || config.cwd || process.cwd()`. When the git tool creates a worktree via `worktree add`, it SHALL set the worktree-scoped cwd to the resolved worktree path so subsequent git operations are scoped to that worktree. When the git tool removes a worktree via `worktree remove`, it SHALL restore the worktree-scoped cwd to the active project, including when the removal fails. When the git tool moves a worktree via `worktree move`, it SHALL update the worktree-scoped cwd to the relocated worktree path so subsequent git operations target the moved worktree.

#### Scenario: git status succeeds against the selected project
- **WHEN** the active project cwd is set to a git repository via `setProjectCwd()` and the `git` tool is called with `action: "status"` and no `path`
- **THEN** the system runs git in the active project cwd and returns `{ ok: true, branch, changes, ahead, behind }`

#### Scenario: Explicit options.cwd overrides the project cwd
- **WHEN** the `git` tool is called with `action: "status"` and an explicit `options.cwd` pointing to a different directory
- **THEN** the system runs git in the explicit `options.cwd` directory

#### Scenario: Falls back to config.cwd when no project is active
- **WHEN** no project is active (`getProjectCwd()` returns `""`) and the `git` tool is called with `action: "status"`
- **THEN** the system runs git in `config.cwd` (or `process.cwd()` if `config.cwd` is unset)

#### Scenario: Worktree add scopes the working directory
- **WHEN** the git tool successfully creates a worktree via `worktree add`
- **THEN** the git tool's working directory is set to the resolved worktree path

#### Scenario: Worktree remove restores the working directory
- **WHEN** the git tool successfully removes a worktree via `worktree remove`
- **THEN** the git tool's working directory is restored to the active project

#### Scenario: Worktree remove failure restores the working directory
- **WHEN** the git tool attempts to remove a worktree via `worktree remove` and the removal fails (e.g., the worktree contains modified or untracked files)
- **THEN** the git tool's working directory is restored to the active project so the agent is not left scoped to a stale worktree

#### Scenario: Worktree move updates the working directory
- **WHEN** the git tool successfully moves a worktree via `worktree move`
- **THEN** the git tool's working directory is updated to the relocated worktree path so subsequent git operations target the moved worktree

#### Scenario: No worktree active uses the active project cwd
- **WHEN** no worktree-scoped cwd is set and no explicit `options.cwd` is provided
- **THEN** the git tool resolves its working directory via `getProjectCwd() || config.cwd || process.cwd()`

### Requirement: Worktree add creates a new branch

The system SHALL support creating a new branch and linking a worktree to it via `git worktree add -b <branch> <path> <ref>` when `path`, `branch`, and `ref` are set. The `worktree add` action SHALL require `path` and `branch`. When the `create` flag is `true` (the default), the system SHALL require `ref` and create a new branch via `-b`. When the `create` flag is `false`, the system SHALL attach the worktree to the existing branch named by `branch` via `git worktree add <path> <branch>` without `-b`, and `ref` SHALL NOT be required. When the `create` flag is `true` (the default) but the branch named by `branch` already exists, the system SHALL detect the existing branch and attach the worktree to it via `git worktree add <path> <branch>` without `-b`, instead of failing with `a branch named '<branch>' already exists`.

#### Scenario: New branch worktree add is preserved

- **WHEN** the `git` tool is called with `action: "worktree"`, `sub: "add"`, a `path`, a `branch`, and a `ref`
- **THEN** the system runs `git worktree add -b <branch> <path> <ref>` and returns `{ ok: true, path, branch, ref }`

#### Scenario: Attach worktree to an existing branch

- **WHEN** the `git` tool is called with `action: "worktree"`, `sub: "add"`, a `path`, a `branch`, and `create: false`
- **THEN** the system runs `git worktree add <path> <branch>` without `-b`, attaches the worktree to the existing branch, and returns `{ ok: true, path, branch }`

#### Scenario: Attach to existing branch does not require a ref

- **WHEN** the `git` tool is called with `action: "worktree"`, `sub: "add"`, a `path`, a `branch`, and `create: false` without a `ref`
- **THEN** the system accepts the call and attaches the worktree to the existing branch without requiring a `ref`

#### Scenario: Attach to an existing branch with default create

- **WHEN** the `git` tool is called with `action: "worktree"`, `sub: "add"`, a `path`, a `branch` that already exists, and `create` left at its default (`true`)
- **THEN** the system detects the existing branch and runs `git worktree add <path> <branch>` without `-b`, attaches the worktree to the existing branch, and returns `{ ok: true, path, branch }` instead of failing with `a branch named '<branch>' already exists`

### Requirement: Branch delete returns worktree hint
The system SHALL detect the "cannot delete branch ... used by worktree" stderr on `branch -d`/`-D` and return a structured hint identifying the worktree path.

#### Scenario: Delete branch used by worktree returns hint
- **WHEN** the `git` tool is called with `action: "branch"`, `delete: true`, and a `branch` that is checked out in a worktree
- **THEN** the system returns `{ ok: false, error, hint }` where `hint` identifies the worktree path and suggests removing it first

### Requirement: Standalone branch create action
The system SHALL support creating a branch without switching HEAD via `git branch <name> [<start-ref>]` when the `create` flag is set.

#### Scenario: Create branch from a start ref
- **WHEN** the `git` tool is called with `action: "branch"`, `create: true`, a `branch`, and a `ref`
- **THEN** the system runs `git branch <branch> <ref>` and returns `{ ok: true, branch, created: true }`

#### Scenario: Create branch without a start ref
- **WHEN** the `git` tool is called with `action: "branch"`, `create: true`, and a `branch` without a `ref`
- **THEN** the system runs `git branch <branch>` and returns `{ ok: true, branch, created: true }`

### Requirement: Worktree remove returns dirty-worktree hint
The system SHALL detect the "contains modified or untracked files" stderr on `worktree remove` and return a structured hint that `--force` is required.

#### Scenario: Remove dirty worktree returns force hint
- **WHEN** the `git` tool is called with `action: "worktree"`, `sub: "remove"`, and a `path` to a dirty worktree without `force`
- **THEN** the system returns `{ ok: false, error, hint }` where `hint` indicates `--force` is required

### Requirement: Worktree add validates path
The system SHALL validate the `path` for `worktree add` and reject paths that would create a nested worktree inside the current repo working tree.

#### Scenario: Nested worktree path rejected
- **WHEN** the `git` tool is called with `action: "worktree"`, `sub: "add"`, and a `path` nested inside the repo working tree
- **THEN** the system returns `{ ok: false, error }` without running git
