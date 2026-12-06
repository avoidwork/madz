# session-search-tool

## MODIFIED Requirements

### Requirement: searchSession returns structured success object

The `session` domain tool's `search` action SHALL return a native structured object with an `ok` boolean field set to `true` on success. The success payload SHALL be spread into the returned object (e.g. `conversation`, `snippets`, or `conversations`) depending on which delegate path was invoked. The former `searchSession` tool name SHALL NOT be registered; session retrieval is the `search` action of the `session` domain tool.

#### Scenario: Full conversation retrieval succeeds
- **WHEN** the `search` action is invoked with a `conversationId` that matches an existing session
- **THEN** the tool returns `{ ok: true, conversation: <content> }`

#### Scenario: Query search succeeds
- **WHEN** the `search` action is invoked with a `query` that matches one or more sessions
- **THEN** the tool returns `{ ok: true, snippets: <results> }`

#### Scenario: Browse succeeds
- **WHEN** the `search` action is invoked with no arguments and sessions exist
- **THEN** the tool returns `{ ok: true, conversations: <array> }`

### Requirement: searchSession returns structured failure object

The `search` action SHALL return a native structured object with an `ok` boolean field set to `false` and an `error` string field carrying a human-readable message on failure.

#### Scenario: No conversations directory exists
- **WHEN** the `search` action is invoked and the sessions directory does not exist
- **THEN** the tool returns `{ ok: false, error: <message> }`

#### Scenario: Conversation not found
- **WHEN** the `search` action is invoked with a `conversationId` that does not match any session
- **THEN** the tool returns `{ ok: false, error: <message> }`

#### Scenario: No query matches
- **WHEN** the `search` action is invoked with a `query` that matches no sessions
- **THEN** the tool returns `{ ok: false, error: <message> }`

#### Scenario: No conversations to browse
- **WHEN** the `search` action is invoked with no arguments and no sessions exist
- **THEN** the tool returns `{ ok: false, error: <message> }`

## ADDED Requirements

### Requirement: Session tool dispatches on an action enum

The `session` domain tool SHALL expose session retrieval and reflection-summary extraction as the `search` and `reflection` actions of a single tool, dispatching on an `action` enum. The former `searchSession` and `reflectionSessions` tool names SHALL NOT be registered.

#### Scenario: Search action retrieves sessions
- **WHEN** the `session` tool is invoked with `action: search`
- **THEN** the system retrieves or searches sessions and returns the structured result

#### Scenario: Reflection action extracts user messages
- **WHEN** the `session` tool is invoked with `action: reflection`
- **THEN** the system extracts user messages from recent sessions and returns the structured result

#### Scenario: Unknown action is rejected
- **WHEN** the `session` tool is invoked with an `action` value outside its enum
- **THEN** the system returns a structured error identifying the invalid action