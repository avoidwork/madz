## ADDED Requirements

### Requirement: Poll completion is reported to the caller

The system SHALL report the result of the background authorization poll (server name, `ok`, and `error` when failed) to a caller-supplied `onAuthComplete` callback, on both success and failure, and SHALL keep logging poll failures.

#### Scenario: Successful exchange

- **WHEN** the poll exchanges the captured code and tokens are persisted
- **THEN** `onAuthComplete` is called once with the server name and `ok: true`

#### Scenario: Failed exchange

- **WHEN** the poll ends without persisting tokens
- **THEN** `onAuthComplete` is called once with the server name, `ok: false`, and the error, and a warning is logged

### Requirement: TUI shows MCP authorization outcome

The TUI SHALL add a system message to the conversation when an MCP authorization completes or fails, and SHALL stop listening when it unmounts.

#### Scenario: Success message

- **WHEN** an MCP authorization completes with `ok: true`
- **THEN** a system message states that the server authenticated

#### Scenario: Failure message

- **WHEN** an MCP authorization completes with `ok: false`
- **THEN** a system message states that authentication failed, including the error
