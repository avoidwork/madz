# async-subagent-validation Specification

## Purpose

Startup validation and governance warning for `subAgentsAsync` configuration entries: remote
subagent URLs are checked against the outbound URL allowlist, graph identifiers are checked
non-empty, invalid entries are logged and skipped without failing startup, and operators are
warned that remote execution bypasses in-process governance.

## Requirements

### Requirement: Async subagent URL allowlist validation

The system SHALL validate every configured `subAgentsAsync` entry's `url` (when present)
against the outbound URL allowlist (`api.allowlist`) at orchestrator startup, using the same
policy as webhook endpoint validation. An empty allowlist SHALL permit any http/https URL.
Entries whose URL fails validation SHALL be logged as a warning and skipped; validation SHALL
never throw or fail startup.

#### Scenario: URL passes the allowlist

- **WHEN** an async subagent entry has a `url` whose host matches an `api.allowlist` entry
- **THEN** the entry SHALL be accepted and registered as an async subagent

#### Scenario: URL fails the allowlist

- **WHEN** an async subagent entry has a `url` whose host is not on a non-empty `api.allowlist`
- **THEN** the entry SHALL be skipped with a warning log
- **THEN** startup SHALL continue and other valid entries SHALL still register

#### Scenario: Malformed or disallowed-scheme URL

- **WHEN** an async subagent entry has a `url` that is not a valid http/https URL
- **THEN** the entry SHALL be skipped with a warning log

### Requirement: Async subagent graph identifier validation

The system SHALL validate that every configured `subAgentsAsync` entry has a non-empty
`graphId` string at orchestrator startup. Entries failing this check SHALL be logged as a
warning and skipped. Because remote graphs live on remote servers, no local registry check is
performed; this limitation SHALL be documented.

#### Scenario: Empty graph identifier

- **WHEN** an async subagent entry has an empty or non-string `graphId`
- **THEN** the entry SHALL be skipped with a warning log
- **THEN** startup SHALL continue

### Requirement: Remote governance startup warning

When at least one valid async subagent is configured, the system SHALL emit a startup warning
stating that async subagents run remotely, that in-process governance (tool classifications,
sandbox permissions, skills middleware) does not apply to them, and that the remote Agent
Protocol server's own authentication and permissions govern. No such warning SHALL be emitted
when no async subagents are configured.

#### Scenario: Warning emitted when configured

- **WHEN** at least one valid async subagent entry is configured
- **THEN** a warning SHALL be logged at startup describing the governance caveat

#### Scenario: No warning when unconfigured

- **WHEN** `subAgentsAsync` is empty or every entry was skipped
- **THEN** no governance warning SHALL be logged
