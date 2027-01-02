# Spec Delta

## MODIFIED Requirements

### Requirement: Resource limits via prlimit
The system SHALL apply resource limits to the sandboxed command via a `prlimit` wrapper, constraining CPU time, address space, and open file descriptors by default. The system SHALL NOT set a default process-count (`nproc`) limit, because `RLIMIT_NPROC` is a per-UID aggregate cap across the whole system and setting it breaks legitimate commands that spawn workers. The system SHALL apply `--nproc` only when the caller explicitly provides a process-count limit.

#### Scenario: Resource limits applied
- **WHEN** a command is executed with resource limits configured
- **THEN** the command runs under `prlimit` with the configured `--cpu`, `--as`, and `--nofile` limits

#### Scenario: nproc omitted by default
- **WHEN** a command is executed with default resource limits and no explicit `nproc`
- **THEN** the `prlimit` argument list does not include `--nproc`

#### Scenario: nproc applied when explicitly provided
- **WHEN** a command is executed with an explicit `nproc` resource limit
- **THEN** the `prlimit` argument list includes `--nproc` with the provided value

#### Scenario: prlimit unavailable
- **WHEN** the `prlimit` binary is unavailable
- **THEN** the tool runs the command without resource limits and reports the effective state
