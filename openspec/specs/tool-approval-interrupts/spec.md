# tool-approval-interrupts Specification

## Purpose

Per-tool human-in-the-loop approval for sensitive tool calls: configuration of
which tools pause for review, which decisions each tool allows, how approval
requests are surfaced to the user, and how decisions (approve, edit, reject,
respond) resume the paused agent.

## Requirements

### Requirement: Per-tool interrupt configuration

The system SHALL accept an `agent.interruptOn` configuration section mapping tool
names to review policies. Each value SHALL be either a boolean (`true` = pause and
allow all decisions; `false` = auto-approve) or an object with a non-empty
`allowedDecisions` array drawn from `approve`, `edit`, `reject`, `respond`, and
optional `description` and `rejectionMessage` fields. The section SHALL default to
empty, in which case no tool is gated and behavior is unchanged.

#### Scenario: Feature off by default

- **WHEN** `agent.interruptOn` is unconfigured or empty
- **THEN** no tool-call approval middleware is registered and no tool call pauses for review

#### Scenario: Boolean policy

- **WHEN** a tool is mapped to `true`
- **THEN** calls to that tool pause for review and all four decision types are allowed

#### Scenario: Invalid decision type rejected

- **WHEN** a configuration entry contains a decision type outside the set
  `approve | edit | reject | respond`, or an empty `allowedDecisions` array
- **THEN** configuration validation fails and the invalid value is rejected

### Requirement: Unknown tool names fail soft

The system SHALL validate configured tool names against the registered orchestrator
tool set at build time. A configured tool name that does not match any registered
tool SHALL be logged as a warning and skipped; agent construction SHALL NOT fail.

#### Scenario: Typo'd tool name

- **WHEN** `agent.interruptOn` contains a tool name that is not registered
- **THEN** a warning is logged naming the unknown tool, the entry is skipped, and the agent builds successfully

### Requirement: Gated tools pause before execution

When a configured tool is called, the system SHALL pause the agent before
executing the tool and SHALL surface the pending action (tool name, arguments,
description, and allowed decisions) to the user.

#### Scenario: Configured tool call pauses

- **WHEN** the model requests a call to a tool listed in `agent.interruptOn`
- **THEN** the agent pauses before execution and the pending action is surfaced with its allowed decisions

#### Scenario: Ungated tool call proceeds

- **WHEN** the model requests a call to a tool not listed in `agent.interruptOn`
- **THEN** the tool executes without pausing

### Requirement: Tool-approval interrupts are distinguished from clarify interrupts

The stream layer SHALL classify interrupt payloads structurally: clarify-shaped
payloads SHALL keep emitting the existing `clarify` event unchanged, and
tool-approval-shaped payloads (carrying `actionRequests`/`reviewConfigs`) SHALL
emit a `toolApproval` event carrying the pending actions, review configurations,
and interrupt id.

#### Scenario: Clarify interrupt unchanged

- **WHEN** an interrupt payload carries a clarify question
- **THEN** a `clarify` event is emitted exactly as before this change

#### Scenario: Tool-approval interrupt

- **WHEN** an interrupt payload carries `actionRequests` and `reviewConfigs`
- **THEN** a `toolApproval` event is emitted with the action requests, review configs, and interrupt id

#### Scenario: Batched action requests

- **WHEN** a single interrupt carries multiple action requests
- **THEN** all action requests are surfaced in the `toolApproval` event

### Requirement: Decision resume semantics

The system SHALL support resuming a paused agent with a decision for each pending
action: `approve` (execute as-is), `edit` (execute with modified arguments),
`reject` (skip execution and feed a rejection message to the model), and
`respond` (return a text response as the tool result without executing). Plain
string resumes (clarify answers) SHALL continue to work unchanged.

#### Scenario: Approve

- **WHEN** the user resumes with an `approve` decision
- **THEN** the tool executes with its original arguments

#### Scenario: Edit

- **WHEN** the user resumes with an `edit` decision carrying modified arguments
- **THEN** the tool executes with the edited arguments

#### Scenario: Reject

- **WHEN** the user resumes with a `reject` decision
- **THEN** the tool does not execute and the rejection message is provided to the model

#### Scenario: Respond

- **WHEN** the user resumes with a `respond` decision carrying text
- **THEN** the tool does not execute and the text is returned as the tool result

### Requirement: Decision validation against allowed set

Before resuming, the system SHALL validate the chosen decision type against the
allowed decisions for that action. A decision type not in the action's allowed
set SHALL be refused and the agent SHALL remain paused.

#### Scenario: Disallowed decision refused

- **WHEN** a tool allows only `approve` and `reject`, and the user resumes with a `respond` decision
- **THEN** the resume is refused, the decision is not applied, and the agent stays paused

### Requirement: Custom rejection messages

The system SHALL support a per-tool `rejectionMessage` configuration. When the
user rejects a gated tool call without supplying their own message, the configured
`rejectionMessage` SHALL be used as the feedback text provided to the model.

#### Scenario: Configured rejection message used

- **WHEN** a tool with `rejectionMessage` configured is rejected without user-supplied text
- **THEN** the configured message is provided to the model as the rejection feedback

#### Scenario: User message takes precedence

- **WHEN** the user rejects with their own message
- **THEN** the user-supplied message is provided to the model instead of the configured one
