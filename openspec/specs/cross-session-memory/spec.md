# cross-session-memory Specification

## Purpose

Provides durable, opt-in agent memory that persists across sessions through a store backend, with configurable namespace scoping so memory can be shared per thread, per assistant, or globally.

## Requirements

### Requirement: Cross-session memory is opt-in

The system SHALL attach a durable store backend to the agent only when the `agent.memory.enabled` configuration is true. When the section is absent or `enabled` is false, no store backend SHALL be attached and agent behaviour SHALL be unchanged from the pre-change baseline.

#### Scenario: Feature disabled by default

- **WHEN** the configuration contains no `agent.memory` section
- **THEN** the orchestrator is constructed without a store backend route and behaves exactly as before the change

#### Scenario: Feature explicitly enabled

- **WHEN** `agent.memory.enabled` is true
- **THEN** the orchestrator is constructed with a durable store backend attached to the agent

### Requirement: Configurable namespace scoping

The system SHALL support three namespace strategies selected by `agent.memory.namespace`: `thread` (per-thread scope, visible only when that thread resumes), `assistant` (per-assistant scope, shared across the assistant's threads), and `static` (one global namespace shared by everything). The configuration schema SHALL reject any namespace value outside this set.

#### Scenario: Thread strategy scopes keys per thread

- **WHEN** `agent.memory.namespace` is `thread`
- **THEN** store keys are scoped to the current thread, and a write from one thread is not visible under a different thread's scope

#### Scenario: Static strategy shares one namespace

- **WHEN** `agent.memory.namespace` is `static`
- **THEN** all threads and assistants resolve to the same namespace and writes are visible across them

#### Scenario: Unknown namespace rejected

- **WHEN** the configuration sets `agent.memory.namespace` to a value other than `thread`, `assistant`, or `static`
- **THEN** configuration validation fails with an error identifying the invalid value

### Requirement: Durable store persistence

The system SHALL persist store items as JSON under the configured `agent.memory.storePath`, which MUST resolve inside the memory directory. The store file SHALL be created on first write when absent, and a corrupt store file SHALL produce a clear error rather than a silently empty store.

#### Scenario: Store file created on first write

- **WHEN** the store path does not exist and the first item is written
- **THEN** the store file is created at the configured path containing the written item

#### Scenario: Values survive a restart

- **WHEN** an item is written in one session and a second session starts on the same namespace
- **THEN** the item is readable from the second session

#### Scenario: Corrupt store file surfaces an error

- **WHEN** the store file exists but contains invalid JSON
- **THEN** the store raises a clear error identifying the corrupt file instead of returning an empty store

### Requirement: Namespace labels cannot escape their scope

The system SHALL validate namespace labels and store keys so that a store key or namespace label cannot escape its namespace through path traversal. Labels containing traversal sequences or characters rejected by the underlying store SHALL be refused with an error.

#### Scenario: Traversal in a namespace label is refused

- **WHEN** a namespace label or resolved scope component contains a path traversal sequence (e.g. `..`)
- **THEN** the store operation is refused with an error and no data is written

### Requirement: Store writes respect PII redaction

When PII redaction is active, the system SHALL pass store write values through the shared PII redactor before persisting them, so redacted patterns (emails, IP addresses) never reach the durable store file.

#### Scenario: Redactable content is redacted before persist

- **WHEN** a store write value contains an email address and PII redaction is enabled
- **THEN** the persisted store item contains the redacted form, not the original address
