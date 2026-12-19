# Spec Delta

## MODIFIED Requirements

### Requirement: bubblewrap namespace isolation with graceful degradation
The system SHALL wrap the sandboxed command in bubblewrap when the `bwrap` binary is available, and SHALL degrade gracefully when it is not. When bubblewrap is used, the system SHALL include `--unshare-net` in the bubblewrap argument list only when network egress is denied, and SHALL omit it when network egress is allowed. The system SHALL bind each path in `config.sandbox.paths` writable inside the bubblewrap sandbox, while keeping the rest of the filesystem read-only.

#### Scenario: bubblewrap available
- **WHEN** the `bwrap` binary is present on PATH
- **THEN** the command runs under bubblewrap with namespace isolation flags

#### Scenario: bubblewrap unavailable
- **WHEN** the `bwrap` binary is not present
- **THEN** the tool runs the command without bubblewrap and reports `bwrap: "unavailable"`

#### Scenario: network denied includes unshare-net
- **WHEN** a command is run under bubblewrap with network egress denied
- **THEN** the bubblewrap argument list includes `--unshare-net`

#### Scenario: network allowed omits unshare-net
- **WHEN** a command is run under bubblewrap with network egress allowed
- **THEN** the bubblewrap argument list omits `--unshare-net`

#### Scenario: sandbox paths bound writable
- **WHEN** a command is run under bubblewrap and `config.sandbox.paths` contains one or more paths
- **THEN** the bubblewrap argument list includes a writable `--bind <path> <path>` for each configured path, and the rest of the filesystem remains read-only

#### Scenario: no sandbox paths configured
- **WHEN** a command is run under bubblewrap and `config.sandbox.paths` is empty or undefined
- **THEN** the bubblewrap argument list contains no writable binds and the filesystem remains read-only
