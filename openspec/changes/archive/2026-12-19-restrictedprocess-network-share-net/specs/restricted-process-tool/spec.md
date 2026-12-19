# Spec Delta

## MODIFIED Requirements

### Requirement: bubblewrap namespace isolation with graceful degradation
The system SHALL wrap the sandboxed command in bubblewrap when the `bwrap` binary is available, and SHALL degrade gracefully when it is not. When bubblewrap is used, the system SHALL include `--share-net` in the bubblewrap argument list only when network egress is allowed, and SHALL omit it when network egress is denied.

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
