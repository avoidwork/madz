# web-subagent-discovery Specification

## Purpose

Defines type-safe subagent discovery for web frontends: subagent stream events (spawn, update, completion) fold into a `SubagentDiscoverySnapshot`-compatible shape so React apps can render live subagent state via `stream.subagents`.

## Requirements

### Requirement: Subagent lifecycle events fold into a discovery snapshot

The adapter SHALL fold subagent stream events into a snapshot keyed by subagent namespace, where each entry tracks the subagent's type, task description, status (`running`, `done`, or `error`), and message/tool-call segments, mirroring the subagent state model used by the TUI subagent store.

#### Scenario: Spawn creates a running entry

- **WHEN** a subagent spawn event (message or tool-start) arrives for a new namespace
- **THEN** the snapshot contains an entry for that namespace with status `running` and, when present, the subagent type and task description

#### Scenario: Completion transitions status

- **WHEN** a completion event arrives for a known subagent namespace
- **THEN** that entry's status transitions to `done` (or `error` for a failure event) while other entries are unchanged

#### Scenario: Concurrent subagents are independent

- **WHEN** events for two different subagent namespaces interleave
- **THEN** each entry accumulates only its own segments and status transitions

### Requirement: Snapshot parsing is defensive

The snapshot folding SHALL be defensive against malformed or partial subagent events: missing fields yield defaults, and unrecognized event shapes leave the snapshot unchanged without throwing.

#### Scenario: Partial event yields defaults

- **WHEN** a subagent event lacks a type or payload
- **THEN** the snapshot is returned unchanged and no exception is thrown

#### Scenario: Subagent completion during render

- **WHEN** a completion event arrives between two reads of the snapshot
- **THEN** each read returns a consistent snapshot object and the later read reflects the completed status
