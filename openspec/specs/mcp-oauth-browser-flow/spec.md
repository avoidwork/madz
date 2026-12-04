# mcp-oauth-browser-flow Specification

## Purpose

Provides a browser-based OAuth2 authorization-code + PKCE flow for MCP servers that bridges a containerized madz process to a host OS browser, so the user can complete authorization in their browser and the container can capture the resulting code.

## Requirements

### Requirement: Callback server captures authorization code

The system SHALL run an ephemeral HTTP callback server bound to localhost that captures the `code` and `state` parameters from an OAuth2 authorization redirect and stores them in a response store.

#### Scenario: Redirect with valid code and state

- **WHEN** the authorization server redirects the browser to the callback server with a `code` and `state`
- **THEN** the callback server stores the code and state in the response store

#### Scenario: Redirect with missing code

- **WHEN** the authorization server redirects to the callback server without a `code` parameter
- **THEN** the callback server records the failure and does not store a code

### Requirement: Callback server validates state

The system SHALL validate the `state` parameter received by the callback server against the value the provider generated, and reject the redirect when they do not match.

#### Scenario: State mismatch rejected

- **WHEN** the callback server receives a `state` that does not match the value the provider generated
- **THEN** the callback server rejects the redirect and does not store the code

#### Scenario: State match accepted

- **WHEN** the callback server receives a `state` that matches the value the provider generated
- **THEN** the callback server accepts the redirect and stores the code

### Requirement: Callback server enforces a timeout

The system SHALL enforce a timeout on the callback port so the flow does not wait indefinitely for a redirect, and SHALL stop the callback server and clear its response store entry when the timeout elapses.

#### Scenario: Callback times out

- **WHEN** no redirect arrives within the configured timeout
- **THEN** the callback server records a timeout, stops the server, and clears the response store entry so the flow can proceed to a failure signal

### Requirement: Authorization URL surfaced via interrupt bridge
The system SHALL surface the authorization URL to the user through a clarification interrupt so the agent pauses until the browser flow completes.

**Updated behavior:** The system SHALL print the authorization URL directly to the user so they can visit it in their browser, without pausing the agent graph or requiring a checkpointer.

#### Scenario: Authorization URL presented
- **WHEN** the provider initiates the browser flow
- **THEN** the authorization URL is printed directly to the user

#### Scenario: Flow does not pause the agent graph
- **WHEN** the provider initiates the browser flow
- **THEN** the agent graph is not paused and no checkpointer is required

### Requirement: Authorization code exchange

The system SHALL exchange the captured authorization code for tokens using the PKCE code verifier and the callback redirect URI. The captured code SHALL be stored on the provider instance so the token exchange can read it directly, and the token request preparation SHALL return `undefined` when no code is available so the SDK falls back to the `authorizationCode` passed to the SDK `auth` rather than sending an empty `code`.

#### Scenario: Code exchanged for tokens

- **WHEN** the callback server captures a valid authorization code
- **THEN** the system exchanges that code for tokens using the PKCE code verifier and the callback redirect URI

#### Scenario: No code available falls back to passed code

- **WHEN** no authorization code is available on the provider instance or in the response store
- **THEN** the token request preparation returns `undefined` and the SDK uses the `authorizationCode` passed to `auth`

### Requirement: Callback server stopped after flow completes or is cancelled

The system SHALL stop the callback server and clear its response store entry after the browser flow completes or is cancelled, on every exit path. Stopping the callback server SHALL also clear all per-flow state, including the PKCE code verifier, the generated state value, and the captured authorization URL, so no stale state leaks into a subsequent flow.

#### Scenario: Server stopped after flow completes

- **WHEN** the browser flow completes (the user finishes authorization or cancels)
- **THEN** the callback server is stopped and its response store entry is cleared

#### Scenario: Server stopped when flow is cancelled

- **WHEN** the user cancels the browser flow
- **THEN** the callback server is stopped and its response store entry is cleared

#### Scenario: Per-flow state cleared when server stops

- **WHEN** the callback server is stopped
- **THEN** the PKCE code verifier, the generated state value, and the captured authorization URL are cleared so no stale state persists into a subsequent flow

### Requirement: Callback server binds to all interfaces

The system SHALL bind the callback server to all interfaces (`0.0.0.0`) by default so the host browser can reach it through a forwarded container port. The bind IP (`callbackIp`) and the redirect URL host (`callbackHost`) SHALL be separate configuration values; `callbackHost` defaults to `localhost` and is what the browser reaches in the redirect URL.

#### Scenario: Server binds to all interfaces by default

- **WHEN** the callback server starts
- **THEN** it binds to `0.0.0.0` by default and the redirect URL points at `localhost`

#### Scenario: Bind IP and redirect host are separate

- **WHEN** `callbackIp` and `callbackHost` are configured independently
- **THEN** the server binds to `callbackIp` and the redirect URL uses `callbackHost`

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
