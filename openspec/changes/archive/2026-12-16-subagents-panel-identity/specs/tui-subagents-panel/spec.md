# Spec Delta

## ADDED Requirements

### Requirement: Subagent events SHALL carry the subagent identity
Each `subagent_*` event emitted by the stream consumer SHALL carry the subagent's `subagentType` and `description` when the identity is known. The identity is derived from the `task` tool's `on_tool_start` event (mode `tools`), whose input carries `{ description, subagent_type }`, and is resolved by the subagent's namespace id (`tools:<call_id>`).

#### Scenario: Subagent event carries identity
- **WHEN** a `subagent_*` event is emitted for a namespace whose id was seen in a `task` tool `on_tool_start` event
- **THEN** the event includes `subagentType` and `description` matching the task tool's input

#### Scenario: Subagent event omits identity when unknown
- **WHEN** a `subagent_*` event is emitted for a namespace whose id was not seen in a `task` tool `on_tool_start` event
- **THEN** the event does not include `subagentType` or `description`

### Requirement: Subagent store SHALL persist identity and status
The subagent store SHALL persist `subagentType`, `description`, `status`, and `startedAt` per entry, and SHALL transition `status` from `running` to `done` or `error` as completion events arrive.

#### Scenario: Store records identity and startedAt
- **WHEN** a `subagent_*` event carrying `subagentType` and `description` is folded into the store
- **THEN** the entry records the identity and a `startedAt` timestamp

#### Scenario: Store transitions status to done
- **WHEN** a subagent completes successfully
- **THEN** the entry's `status` transitions from `running` to `done`

#### Scenario: Store transitions status to error
- **WHEN** a subagent fails
- **THEN** the entry's `status` transitions from `running` to `error`

## MODIFIED Requirements

### Requirement: SUBAGENTS panel SHALL render subagent activity

`src/tui/subagentsPanel.js` SHALL render each subagent's reasoning/message segments and tool calls, keyed by namespace. Each subagent block SHALL be identified by its real agent type as the header, and SHALL show the task description, a live status indicator, an expandable tool-call detail (input/output), and elapsed time.

#### Scenario: Panel renders subagent message segments

- **WHEN** the SUBAGENTS panel is rendered with a subagent store containing a subagent's message segments
- **THEN** the panel renders the subagent's message content

#### Scenario: Panel renders subagent reasoning segments

- **WHEN** the SUBAGENTS panel is rendered with a subagent store containing a subagent's reasoning segments
- **THEN** the panel renders the subagent's reasoning content

#### Scenario: Panel renders subagent tool calls

- **WHEN** the SUBAGENTS panel is rendered with a subagent store containing a subagent's tool calls
- **THEN** the panel renders the subagent's tool call activity

#### Scenario: Panel renders the real agent type as the header

- **WHEN** the SUBAGENTS panel is rendered with a subagent store entry carrying a `subagentType`
- **THEN** the panel renders that agent type as the block header

#### Scenario: Panel renders the task description

- **WHEN** the SUBAGENTS panel is rendered with a subagent store entry carrying a `description`
- **THEN** the panel renders the task description

#### Scenario: Panel renders a live status indicator

- **WHEN** the SUBAGENTS panel is rendered with a subagent store entry carrying a `status`
- **THEN** the panel renders a status indicator reflecting `running`, `done`, or `error`

#### Scenario: Panel renders expandable tool-call detail

- **WHEN** the SUBAGENTS panel is rendered with a subagent store entry carrying tool calls with input/output
- **THEN** the panel renders the tool-call input and output in an expandable detail

#### Scenario: Panel renders elapsed time

- **WHEN** the SUBAGENTS panel is rendered with a subagent store entry carrying a `startedAt`
- **THEN** the panel renders the elapsed time since `startedAt`
