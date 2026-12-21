# Spec Delta

## MODIFIED Requirements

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
