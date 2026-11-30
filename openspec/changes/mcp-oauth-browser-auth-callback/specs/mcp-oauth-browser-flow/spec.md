# Spec Delta

## MODIFIED Requirements

### Requirement: Callback server stopped after flow completes or is cancelled

The system SHALL stop the callback server and clear its response store entry after the browser flow completes or is cancelled, on every exit path. Stopping the callback server SHALL preserve the per-flow state needed to complete a re-invoked token exchange, so a flow that is cancelled or times out can still complete its exchange on a subsequent invocation.

#### Scenario: Server stopped after flow completes

- **WHEN** the browser flow completes (the user finishes authorization or cancels)
- **THEN** the callback server is stopped and its response store entry is cleared

#### Scenario: Server stopped when flow is cancelled

- **WHEN** the user cancels the browser flow
- **THEN** the callback server is stopped and its response store entry is cleared

#### Scenario: Per-flow state cleared when server stops

- **WHEN** the callback server is stopped
- **THEN** the response store entry is cleared while the PKCE code verifier, the generated state value, and the client information are preserved so a re-invoked auth can complete the token exchange

#### Scenario: Per-flow state preserved when server stops

- **WHEN** the callback server is stopped
- **THEN** the PKCE code verifier, the generated state value, and the client information are preserved so a re-invoked auth can complete the token exchange

#### Scenario: Response store entry cleared when server stops

- **WHEN** the callback server is stopped
- **THEN** the response store entry for the flow is cleared
