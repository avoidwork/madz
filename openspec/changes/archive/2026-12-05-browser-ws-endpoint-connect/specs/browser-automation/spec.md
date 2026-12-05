# Spec Delta

## ADDED Requirements

### Requirement: Browser tool connects to a remote browser via BROWSER_WS_ENDPOINT
The system SHALL support a `BROWSER_WS_ENDPOINT` environment variable. When it is set to a valid WebSocket endpoint, the browser tool SHALL connect to the remote browser over the DevTools Protocol WebSocket instead of launching a local Chromium. When it is unset, the tool SHALL keep its existing local-launch behavior unchanged.

#### Scenario: Remote endpoint is set
- **WHEN** `BROWSER_WS_ENDPOINT` is set to a valid `ws://` or `wss://` endpoint and the browser tool is invoked
- **THEN** the tool connects to the remote browser over the WebSocket and does not launch a local Chromium

#### Scenario: Remote endpoint is unset
- **WHEN** `BROWSER_WS_ENDPOINT` is not set and the browser tool is invoked
- **THEN** the tool launches the local headless Chromium exactly as before

### Requirement: Browser tool validates the remote endpoint scheme
The system SHALL validate that `BROWSER_WS_ENDPOINT` uses the `ws://` or `wss://` scheme before connecting, and SHALL reject any other value with a clear error.

#### Scenario: Malformed endpoint is rejected
- **WHEN** `BROWSER_WS_ENDPOINT` is set to a value that is not a `ws://` or `wss://` URL and the browser tool is invoked
- **THEN** the tool returns a structured error indicating the endpoint is invalid, without attempting a connection

### Requirement: Browser tool reports remote connection failures clearly
The system SHALL wrap a failed connection to `BROWSER_WS_ENDPOINT` so the resulting error names the `BROWSER_WS_ENDPOINT` variable and the failure, rather than surfacing an opaque stack trace.

#### Scenario: Endpoint is unreachable
- **WHEN** `BROWSER_WS_ENDPOINT` points at an unreachable or dead browser and the browser tool is invoked
- **THEN** the tool returns a structured error naming `BROWSER_WS_ENDPOINT` and the connection failure

### Requirement: Browser tool keeps the remote endpoint secret
The system SHALL read `BROWSER_WS_ENDPOINT` from the process environment only. The endpoint value SHALL NOT be persisted to config files or written to logs.

#### Scenario: Endpoint is not logged
- **WHEN** the browser tool connects to a remote endpoint, succeeds, or fails
- **THEN** the endpoint URL does not appear in any log output or persisted configuration