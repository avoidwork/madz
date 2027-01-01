# subagentsasync-validation Specification

## Purpose

Startup validation of async subagent configuration entries, enforcing URL allowlist policy, scheme restrictions, mode constraints, and credential-shaped header detection with log-and-skip semantics.

## Requirements

### Requirement: Startup validation of subAgentsAsync entries

The system SHALL validate each entry in `config.subAgentsAsync` at startup, before the orchestrator agent is constructed. Validation SHALL check: (1) `graphId` is present and non-empty, (2) `url` (when present) passes the outbound URL allowlist and uses an allowed scheme, (3) `mode` (when present) is one of the permitted values, and (4) `headers` (when present) are inspected for credential-shaped values.

#### Scenario: Valid entry passes validation
- **WHEN** a `subAgentsAsync` entry has a non-empty `graphId`, a valid `https://` URL within the allowlist, and a permitted `mode`
- **THEN** the entry SHALL be included in the validated output and passed to definition construction

#### Scenario: Entry with no URL passes validation
- **WHEN** a `subAgentsAsync` entry has a non-empty `graphId` and no `url` field
- **THEN** the entry SHALL be included in the validated output (URL is optional)

#### Scenario: Empty subAgentsAsync section is a no-op
- **WHEN** `config.subAgentsAsync` is empty or undefined
- **THEN** the validation SHALL return an empty result with no log output

### Requirement: URL validation against outbound allowlist

The system SHALL validate the `url` field of each `subAgentsAsync` entry using the existing outbound URL filter (`filterUrl()` from `src/sandbox/urlFilter.js`) with the configured allowlist (`config.api.allowlist`). URLs with forbidden schemes (`file://`, `gopher://`, `dict://`, etc.) SHALL be rejected. URLs outside the allowlist SHALL be rejected when the allowlist is non-empty.

#### Scenario: Forbidden scheme is rejected
- **WHEN** a `subAgentsAsync` entry has `url: "file:///etc/passwd"`
- **THEN** the entry SHALL be excluded from the validated output and a warning SHALL be logged with the entry name and reason

#### Scenario: URL outside allowlist is rejected
- **WHEN** a `subAgentsAsync` entry has a URL whose host is not in `config.api.allowlist` and the allowlist is non-empty
- **THEN** the entry SHALL be excluded from the validated output and a warning SHALL be logged

#### Scenario: Valid URL within allowlist is accepted
- **WHEN** a `subAgentsAsync` entry has `url: "https://allowed-host.example.com/agent"` and the host is in the allowlist
- **THEN** the entry SHALL be included in the validated output

### Requirement: Mode validation

The system SHALL validate that the `mode` field (when present) is one of the permitted values: `isolated` or `fork`.

#### Scenario: Invalid mode is rejected
- **WHEN** a `subAgentsAsync` entry has `mode: "invalid"`
- **THEN** the entry SHALL be excluded from the validated output and a warning SHALL be logged

### Requirement: Credential-shaped header detection

The system SHALL inspect `headers` values for credential-shaped patterns (e.g., values matching `Bearer`, `Basic`, `token=`, `key=`, `secret`, `password`). When detected, the system SHALL log a warning but SHALL NOT reject the entry — headers legitimately carry authentication tokens.

#### Scenario: Credential-shaped header triggers warning
- **WHEN** a `subAgentsAsync` entry has `headers: { Authorization: "Bearer sk-abc123" }`
- **THEN** a warning SHALL be logged noting the entry name and that credential-shaped headers were detected, but the entry SHALL still be included in the validated output

#### Scenario: Header values are never logged in full
- **WHEN** logging a warning about credential-shaped headers
- **THEN** the log message SHALL NOT include the full header value — it SHALL be redacted or omitted

### Requirement: Log-and-skip semantics

Invalid entries SHALL be logged at `warn` level with the entry name and rejection reason, then skipped. The orchestrator SHALL start without the invalid entries rather than refusing to boot. The startup log SHALL make skipped entries visible.

#### Scenario: Mixed valid and invalid entries
- **WHEN** `subAgentsAsync` contains one valid entry and one invalid entry
- **THEN** the valid entry SHALL be included in the output, the invalid entry SHALL be logged and excluded, and the orchestrator SHALL start successfully

#### Scenario: All entries invalid
- **WHEN** all `subAgentsAsync` entries fail validation
- **THEN** all invalid entries SHALL be logged, the validated output SHALL be empty, and the orchestrator SHALL start without async subagents

### Requirement: URL query string redaction in logs

When logging a rejected URL, the system SHALL redact query parameters to prevent leaking secrets embedded in URLs.

#### Scenario: URL with query parameters is redacted in log
- **WHEN** a URL like `https://host/path?token=secret123` is rejected
- **THEN** the log message SHALL show the URL without query parameters (e.g., `https://host/path`)
