# Spec Delta

## REMOVED Requirements

### Requirement: Idle session timeout
The system SHALL close terminal sessions that have been idle for longer than the configured idle timeout.

**Reason**: The idle timeout forcibly disconnects a user's terminal session even when they intend to keep working. The desired behavior is to keep the session alive indefinitely and let the user exit explicitly by closing the tab or typing `/exit`.

**Migration**: Sessions are no longer closed on a timer. The client now reconnects automatically on a transient WebSocket close.

#### Scenario: Idle session closed
- **WHEN** a session has no activity for longer than the configured idle timeout
- **THEN** the server closes the session and tears down the PTY connection

## ADDED Requirements

### Requirement: Client auto-reconnect
The browser client SHALL re-establish the WebSocket connection with a small backoff when the connection closes, instead of terminating the session.

#### Scenario: Transient close triggers reconnect
- **WHEN** the WebSocket connection closes unexpectedly
- **THEN** the client re-establishes the WebSocket connection with a small backoff

#### Scenario: Reconnect backoff is bounded
- **WHEN** the client repeatedly fails to reconnect
- **THEN** the client backs off with a capped delay rather than hammering the server
