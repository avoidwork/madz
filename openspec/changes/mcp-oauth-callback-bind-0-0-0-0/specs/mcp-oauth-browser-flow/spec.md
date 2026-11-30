# Spec Delta

## MODIFIED Requirements

### Requirement: Callback server binds to loopback

The system SHALL bind the callback server to all interfaces (`0.0.0.0`) by default so the host browser can reach it through a forwarded container port, and the redirect URL SHALL be consistent with the bound address.

#### Scenario: Server binds to loopback

- **WHEN** the callback server starts
- **THEN** it binds to all interfaces by default and the redirect URL points at the loopback address
