# Spec Delta

## MODIFIED Requirements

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
