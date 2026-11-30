# Spec Delta

## MODIFIED Requirements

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
