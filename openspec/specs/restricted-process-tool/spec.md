# restricted-process-tool Specification

## Purpose

Provides a `restrictedProcess` tool that runs shell commands under a layered sandbox — process-group kill, resource limits, filesystem and network containment — with graceful degradation when a sandbox primitive is unavailable.

## Requirements

### Requirement: Restricted process tool with layered sandbox
The system SHALL provide a `restrictedProcess` tool that executes shell commands under a layered sandbox, coexisting with the existing `process` tool. The tool SHALL return a native structured object on every path: `{ ok: true, ... }` on success and `{ ok: false, error: ... }` on failure. The tool SHALL report spawn failures, signal deaths, and timeouts accurately instead of crashing the host process or masking them as success.

#### Scenario: Successful command execution
- **WHEN** a command is executed through the `restrictedProcess` tool
- **THEN** the tool returns `{ ok: true, exitCode, stdout, stderr }` with the command's output

#### Scenario: Command length validation
- **WHEN** a command longer than 4096 characters is submitted
- **THEN** the tool returns `{ ok: false, error }` describing the length violation

#### Scenario: Background spawn failure does not crash the host
- **WHEN** a background command's spawn fails (e.g. a broken sandbox binary or exec error)
- **THEN** the tool returns `{ ok: false, error }` and does not throw an uncaught exception that crashes the host process

#### Scenario: Background spawn failure returns ok false
- **WHEN** a background command's spawn fails and no pid is available
- **THEN** the tool returns `{ ok: false, error }` instead of `{ ok: true }` with an undefined pid

#### Scenario: Signal death reported as non-zero exit
- **WHEN** a command is terminated by a signal (e.g. SIGSEGV, SIGKILL)
- **THEN** the tool reports a non-zero exit code and the signal name, not `{ ok: true, exitCode: 0 }`

#### Scenario: Timeout reported distinctly
- **WHEN** a command exceeds its configured timeout
- **THEN** the tool returns a result with a `timedOut: true` flag, distinguishable from a normal run

### Requirement: Process-group kill on timeout
The system SHALL spawn the sandboxed command with `detached: true` so the child is a process-group leader, and on timeout SHALL signal the entire process group with `SIGTERM`, escalating to `SIGKILL` after a grace window if the group is still alive.

#### Scenario: Timeout kills the whole process tree
- **WHEN** a command that spawns a grandchild exceeds the timeout
- **THEN** the tool signals the process group with `SIGTERM` and then `SIGKILL`, terminating the parent and all descendants

#### Scenario: Process group already gone
- **WHEN** the process group has already exited when the kill is attempted
- **THEN** the tool does not throw and reports the group as terminated

### Requirement: Resource limits via prlimit
The system SHALL apply resource limits to the sandboxed command via a `prlimit` wrapper, constraining CPU time, address space, open file descriptors, and process count.

#### Scenario: Resource limits applied
- **WHEN** a command is executed with resource limits configured
- **THEN** the command runs under `prlimit` with the configured `--cpu`, `--as`, `--nofile`, and `--nproc` limits

#### Scenario: prlimit unavailable
- **WHEN** the `prlimit` binary is unavailable
- **THEN** the tool runs the command without resource limits and reports the effective state

### Requirement: Landlock filesystem control with graceful degradation
The system SHALL apply Landlock filesystem access control when the kernel supports it, restricting writes to the workspace and protecting `.git`, `.env`, and credential files, and SHALL degrade gracefully when Landlock is unavailable.

#### Scenario: Landlock available
- **WHEN** Landlock is supported by the kernel and `landlock-js` loads
- **THEN** the sandboxed command is restricted to read system paths and write only to the workspace

#### Scenario: Landlock unavailable
- **WHEN** `landlock_add_rule` returns `EOPNOTSUPP` or `landlock-js` fails to load
- **THEN** the tool skips Landlock and reports `landlock: "unavailable"` without crashing

### Requirement: Network default-deny with allowlist
The system SHALL expose a config-driven network allowlist for the sandboxed command, defaulting to deny, and SHALL report the effective network state.

#### Scenario: Network denied
- **WHEN** network access is not allowed for the sandboxed command
- **THEN** the tool reports `network: "denied"` and the command runs with network access restricted

#### Scenario: Network allowed
- **WHEN** network access is allowed for the sandboxed command
- **THEN** the tool reports `network: "allowed"` and the command runs normally

### Requirement: bubblewrap namespace isolation with graceful degradation

The system SHALL wrap the sandboxed command in bubblewrap when the `bwrap` binary is available, and SHALL degrade gracefully when it is not. When bubblewrap is used, the system SHALL include `--share-net` in the bubblewrap argument list only when network egress is allowed, and SHALL omit it when network egress is denied. The system SHALL bind each path in `config.sandbox.paths` writable inside the bubblewrap sandbox, while keeping the rest of the filesystem read-only. The `config.sandbox.paths` allowlist SHALL include `/dev/null`. The system SHALL bind `/dev/urandom` inside the bubblewrap sandbox so commands that read random bytes succeed. The system SHALL pass the command to the inner shell as a separate argv element rather than embedding it in a shell string, so that newlines in multi-line commands are preserved. The system SHALL pass the seccomp filter to bubblewrap as a file descriptor via the spawn stdio rather than a shell redirection. The system SHALL bind the application root (`config.appPath`) inside the bubblewrap sandbox so that git commands can resolve a worktree's git directory, and SHALL bind the resolved command cwd so the command's working files remain accessible, and SHALL set the working directory (`--chdir`) to the resolved command cwd. The system SHALL bind the home directory read-only inside the bubblewrap sandbox so that the `$HOME` value exported into the namespace resolves to a real directory, and SHALL bind `/etc/passwd` and `/etc/group` read-only so that user and group lookups for the invoking uid succeed. Both binds SHALL be omitted, without failing the sandbox, when the host path is absent or fails sandbox path validation. The system SHALL bind `/tmp` read-write from the host inside the bubblewrap sandbox so that files written to `/tmp` persist across sandboxed executions, rather than mounting `/tmp` as an ephemeral tmpfs that is discarded when the sandbox exits. The `~/.npm` and `~/.cache` directories SHALL remain mounted as ephemeral tmpfs so those caches are not persisted.

#### Scenario: bubblewrap available
- **WHEN** the `bwrap` binary is present on PATH
- **THEN** the command runs under bubblewrap with namespace isolation flags

#### Scenario: bubblewrap unavailable
- **WHEN** the `bwrap` binary is not present
- **THEN** the tool runs the command without bubblewrap and reports `bwrap: "unavailable"`

#### Scenario: network denied includes unshare-net
- **WHEN** a command is run under bubblewrap with network egress denied
- **THEN** the network namespace is unshared by `--unshare-all` and `--share-net` is not emitted

#### Scenario: network allowed omits unshare-net
- **WHEN** a command is run under bubblewrap with network egress allowed
- **THEN** the bubblewrap argument list omits `--unshare-net` and includes `--share-net`

#### Scenario: network allowed includes share-net
- **WHEN** a command is run under bubblewrap with network egress allowed
- **THEN** the bubblewrap argument list includes `--share-net`

#### Scenario: network denied omits share-net
- **WHEN** a command is run under bubblewrap with network egress denied
- **THEN** the bubblewrap argument list omits `--share-net`

#### Scenario: sandbox paths bound writable
- **WHEN** a command is run under bubblewrap and `config.sandbox.paths` contains one or more paths
- **THEN** the bubblewrap argument list includes a writable `--bind <path> <path>` for each configured path, and the rest of the filesystem remains read-only

#### Scenario: no sandbox paths configured
- **WHEN** a command is run under bubblewrap and `config.sandbox.paths` is empty or undefined
- **THEN** the bubblewrap argument list contains no writable binds and the filesystem remains read-only

#### Scenario: /dev/null is readable inside the sandbox
- **WHEN** a command reads from `/dev/null` (e.g. `cat /dev/null`) inside the sandbox
- **THEN** the command succeeds without a permission error

#### Scenario: /dev/null is writable for redirects inside the sandbox
- **WHEN** a command redirects output to `/dev/null` (e.g. `echo "x" 2>/dev/null`) inside the sandbox
- **THEN** the command succeeds without a permission error

#### Scenario: /dev/null is bound writable
- **WHEN** the bubblewrap argument list is built from `config.sandbox.paths`
- **THEN** the argument list includes `--bind /dev/null /dev/null`

#### Scenario: /dev/urandom is readable inside the sandbox
- **WHEN** a command reads from `/dev/urandom` (e.g. `head -c 8 /dev/urandom`) inside the sandbox
- **THEN** the command succeeds without a permission error

#### Scenario: /dev/urandom is bound writable
- **WHEN** the bubblewrap argument list is built from `config.sandbox.paths`
- **THEN** the argument list includes `--bind /dev/urandom /dev/urandom`

#### Scenario: /dev/urandom is bound with --dev-bind
- **WHEN** the bubblewrap argument list is built
- **THEN** the argument list includes `--dev-bind /dev/urandom /dev/urandom`

#### Scenario: command passed as separate argv element
- **WHEN** the bubblewrap argument list is built for a multi-line command
- **THEN** the command is passed to the inner shell as a separate argv element, preserving its newlines

#### Scenario: seccomp filter passed via stdio
- **WHEN** the bubblewrap argument list is built
- **THEN** the seccomp filter is passed to bubblewrap as a file descriptor via the spawn stdio, not a shell redirection

#### Scenario: application root bound for worktree git resolution
- **WHEN** a command is run under bubblewrap and the resolved cwd is a git worktree
- **THEN** the bubblewrap argument list binds `config.appPath` so git can resolve the worktree's git directory

#### Scenario: resolved cwd bound for working files
- **WHEN** the bubblewrap argument list is built
- **THEN** the argument list binds the resolved command cwd so the command's working files remain accessible

#### Scenario: working directory set to resolved cwd
- **WHEN** the bubblewrap argument list is built
- **THEN** the argument list sets `--chdir` to the resolved command cwd

#### Scenario: home directory bound so HOME resolves
- **WHEN** the bubblewrap argument list is built and the home directory exists on the host and passes sandbox path validation
- **THEN** the argument list binds the home directory read-only, and the `$HOME` value exported into the namespace resolves to a real directory

#### Scenario: home bind is independent of network state
- **WHEN** the bubblewrap argument list is built with network egress denied
- **THEN** the home directory bind is still present, because the mount list is orthogonal to the network namespace decision

#### Scenario: absent home directory degrades gracefully
- **WHEN** the bubblewrap argument list is built and the home directory does not exist on the host
- **THEN** the argument list omits the home bind and the sandbox still starts, rather than failing to spawn

#### Scenario: home path validated before binding
- **WHEN** the home directory resolves outside the sandbox allowlist, or through a symlink to such a location
- **THEN** the home bind is omitted rather than mounted, so the sandbox is not widened beyond the allowlist

#### Scenario: user and group databases bound for uid lookups
- **WHEN** the bubblewrap argument list is built
- **THEN** the argument list binds `/etc/passwd` and `/etc/group` read-only, so a command can resolve the invoking uid and gid inside the namespace

#### Scenario: absent user database degrades gracefully
- **WHEN** the bubblewrap argument list is built and `/etc/passwd` or `/etc/group` does not exist on the host
- **THEN** the argument list omits the missing file and the sandbox still starts

#### Scenario: /tmp bound read-write as a persistent scratchpad
- **WHEN** the bubblewrap argument list is built
- **THEN** the argument list binds `/tmp` read-write from the host (`--bind /tmp /tmp`), so files written to `/tmp` persist across sandboxed executions

#### Scenario: /tmp is not mounted as an ephemeral tmpfs
- **WHEN** the bubblewrap argument list is built
- **THEN** the argument list does not mount `/tmp` as a `--tmpfs`, so the scratchpad is not discarded when the sandbox exits

#### Scenario: npm and cache directories remain ephemeral tmpfs
- **WHEN** the bubblewrap argument list is built and the home directory is bound
- **THEN** the argument list still mounts `~/.npm` and `~/.cache` as `--tmpfs`, so those caches remain ephemeral

### Requirement: Working directory resolution from active project cwd
The system SHALL resolve the `restrictedProcess` tool's working directory when spawning commands, preferring the worktree-scoped cwd when set, with the resolution order `getWorktreeCwd() || getProjectCwd() || config.cwd || process.cwd()`.

#### Scenario: Working directory resolved
- **WHEN** a command is executed through the `restrictedProcess` tool
- **THEN** the command runs in the active project cwd

#### Scenario: Worktree cwd takes precedence
- **WHEN** a worktree-scoped cwd is set via `setWorktreeCwd()` and a command is executed through the `restrictedProcess` tool
- **THEN** the command runs in the worktree-scoped cwd
