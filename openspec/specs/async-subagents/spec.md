# async-subagents Specification

## Purpose

Enables experimental async subagent delegation: the orchestrator launches a background subagent, continues working, and receives a completion notification when the subagent finishes, with task state persisted across compaction and checkpointing.

## Requirements

### Requirement: Async subagent configuration

The system SHALL provide an experimental, gated `subAgentsAsync` configuration section keyed by
agent name. Each entry SHALL require a `graphId` and MAY specify `url`, `headers`,
`notifyParent`, and `mode` (`isolated`|`fork`). The section SHALL default to empty so the
feature is off unless explicitly configured. At orchestrator startup, each entry SHALL undergo
semantic validation; invalid entries SHALL be logged and skipped, and async subagent definitions
SHALL be produced from validated entries only.

#### Scenario: Async subagent config is empty by default

- **WHEN** no `subAgentsAsync` section is configured
- **THEN** the resolved config SHALL contain an empty `subAgentsAsync` object
- **THEN** no async subagent definitions SHALL be produced

#### Scenario: Async subagent config is validated

- **WHEN** a `subAgentsAsync` entry is configured with a `graphId` and a `url` that passes the
  outbound allowlist
- **THEN** the config SHALL validate and expose the entry
- **THEN** an async subagent definition SHALL be produced with the configured `graphId`

#### Scenario: Invalid entries are skipped at startup

- **WHEN** a `subAgentsAsync` entry fails semantic validation (URL not on the allowlist, or
  empty `graphId`)
- **THEN** the entry SHALL be logged as a warning and skipped
- **THEN** no async subagent definition SHALL be produced for it
- **THEN** startup SHALL continue with the remaining valid entries

### Requirement: Async subagent definitions

The system SHALL build async subagent definitions from the `subAgentsAsync` config. Each definition SHALL carry the agent name, description, `graphId`, and any configured `url`, `headers`, `notifyParent`, or `mode`. Async definitions SHALL be passed to the orchestrator alongside sync definitions, and the orchestrator SHALL separate them by the presence of `graphId`.

#### Scenario: Async definitions are produced from config

- **WHEN** `subAgentsAsync` config contains an entry for an agent
- **THEN** an async subagent definition SHALL be produced with that agent's name and `graphId`

#### Scenario: No async definitions when config is empty

- **WHEN** `subAgentsAsync` config is empty
- **THEN** no async subagent definitions SHALL be produced
- **THEN** the orchestrator SHALL behave as before with only sync definitions

### Requirement: Async subagent completion notification

When an async subagent completes, the system SHALL deliver a completion notification to the launching agent through the stream layer. The notification SHALL be detectable via notification metadata with source `async_subagent` and SHALL be forwarded to the streaming callback as a distinct `async_subagent_notification` event.

#### Scenario: Completion notification is forwarded

- **WHEN** a streamed message carries notification metadata with source `async_subagent`
- **THEN** the system SHALL forward it to the streaming callback as an `async_subagent_notification` event
- **THEN** the event SHALL carry the task event payload

#### Scenario: Ordinary human messages are not treated as notifications

- **WHEN** a streamed human message carries no `async_subagent` notification metadata
- **THEN** the system SHALL NOT emit an `async_subagent_notification` event
- **THEN** the message SHALL be handled as before

### Requirement: Async task state checkpointing

The system SHALL persist async subagent task state so it survives context compaction and session checkpointing.

#### Scenario: Async task state survives checkpointing

- **WHEN** an async subagent task is launched and the session is checkpointed
- **THEN** the task state SHALL be retained in the checkpointed state
- **THEN** the task state SHALL be available after a restart
