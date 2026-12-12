# slack-inbox Specification

## Purpose

TBD - created by archiving change slack-messaging-tool. Update Purpose after archive.

## Requirements

### Requirement: Inbound event persistence
In conversation mode, inbound Slack message events SHALL be persisted to a durable inbox file so they survive between tool calls and process restarts. Events MUST be deduplicated by Slack event ID.

#### Scenario: Event persisted
- **WHEN** a message event arrives via the listener
- **THEN** it is appended to the inbox with its event id, channel, timestamp, and text

#### Scenario: Duplicate suppressed
- **WHEN** an event with an already-stored event id arrives
- **THEN** it is not stored again

### Requirement: Inbox size cap
The inbox SHALL enforce a maximum size. When the cap is reached, the oldest read events SHALL be evicted first; the system MUST NOT grow without bound.

#### Scenario: Cap enforced
- **WHEN** the inbox exceeds its size cap
- **THEN** oldest read events are evicted to bring it back under the cap

### Requirement: Drain on receive
The `receive` action SHALL return undelivered inbox events and mark them read, keeping the tool call request/response while delivering near-real-time inbound messages.

#### Scenario: Drain returns and marks
- **WHEN** `receive` is invoked with undelivered events present
- **THEN** those events are returned and marked read

#### Scenario: Empty inbox
- **WHEN** `receive` is invoked with no undelivered events
- **THEN** the result is an empty list, not an error

### Requirement: Listener lifecycle
In conversation mode with `SLACK_APP_TOKEN` present, a background listener SHALL run for the process lifetime, subscribed to message events for channels, groups, and DMs. It SHALL reconnect with backoff on disconnect and shut down cleanly on process exit.

#### Scenario: Listener starts with credentials
- **WHEN** conversation mode is enabled and `SLACK_APP_TOKEN` is set
- **THEN** the listener starts and persists inbound events to the inbox

#### Scenario: Clean shutdown
- **WHEN** the process exits
- **THEN** the listener closes its connection without leaking handles

### Requirement: Polling fallback
When the socket connection is unavailable beyond the retry budget, `receive` SHALL fall back to polling channel history with a persisted per-channel cursor, so bidirectionality degrades gracefully instead of breaking.

#### Scenario: Fallback on socket failure
- **WHEN** the listener cannot maintain a connection
- **THEN** `receive` polls channel history since the last persisted cursor and returns new events

#### Scenario: Cursor persistence
- **WHEN** polling returns events
- **THEN** the per-channel cursor is persisted so the next poll resumes without duplicates

### Requirement: Untrusted inbound content
Inbound events SHALL be treated as untrusted data. They MUST be sanitized before being surfaced to the model and MUST NOT be interpreted as instructions.

#### Scenario: Sanitization
- **WHEN** an inbound event contains control characters or instruction-like content
- **THEN** it is sanitized and presented as data, not executed
