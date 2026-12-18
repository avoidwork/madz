## Purpose

The `todo` tool lets the agent maintain a persistent, session-scoped todo list, enforcing ASCII-only keys and content.

## Requirements

### Requirement: Agent SHALL only use English for todo entries
When using the `todo` tool, the agent SHALL only write English text to the `key` and `content` fields.
This prevents unexpected multi-language content from appearing in stored todos.
Non-ASCII characters in the agent's output are silently stripped by the tool as a safety net.

#### Scenario: Agent writes English-only content
- **WHEN** the agent calls `todo` with `action: "create"`, `key: "fix-login-bug"`, `content: "Fix authentication timeout"`
- **THEN** the todo is stored with the provided key and content unchanged

#### Scenario: Agent accidentally includes non-English text (safety net)
- **WHEN** the agent calls `todo` with `action: "create"`, `key: "møde-i morgen"`, `content: "Discuss Q3 roadmap"`
- **THEN** the tool strips non-ASCII from the key, storing `"m-de-i morgen"`, while content passes through unchanged

### Requirement: Key field accepts only ASCII characters
The `key` field SHALL only contain ASCII characters (Unicode code points 0–127).
Any non-ASCII characters in the provided key are silently stripped before storage.

#### Scenario: Key with accented characters is stripped
- **WHEN** the agent calls `todo` with `action: "create"`, `key: "fix-café-bug"`, `content: "Fix it"`
- **THEN** the todo is stored with key `"fix-cafe-bug"`

#### Scenario: Key with emoji is stripped
- **WHEN** the agent calls `todo` with `action: "create"`, `key: "fix-🐛-bug"`, `content: "Fix it"`
- **THEN** the todo is stored with key `"fix--bug"`

#### Scenario: Key with CJK characters is stripped
- **WHEN** the agent calls `todo` with `action: "create"`, `key: "修复-bug"`, `content: "Fix it"`
- **THEN** the todo is stored with key `"-bug"`

#### Scenario: ASCII-only key passes through unchanged
- **WHEN** the agent calls `todo` with `action: "create"`, `key: "fix-login-bug"`, `content: "Fix it"`
- **THEN** the todo is stored with key `"fix-login-bug"`

### Requirement: Content field accepts only ASCII characters
The `content` field SHALL only contain ASCII characters (Unicode code points 0–127).
Any non-ASCII characters in the provided content are silently stripped before storage.

#### Scenario: Content with accented characters is stripped
- **WHEN** the agent calls `todo` with `action: "create"`, `key: "notes"`, `content: "Meet at café tomorrow"`
- **THEN** the todo is stored with content `"Meet at cafe tomorrow"`

#### Scenario: Content with emoji is stripped
- **WHEN** the agent calls `todo` with `action: "create"`, `key: "notes"`, `content: "Buy 🥑 and 🍞"`
- **THEN** the todo is stored with content `"Buy  and "`

#### Scenario: Content with RTL characters is stripped
- **WHEN** the agent calls `todo` with `action: "create"`, `key: "notes"`, `content: "مرحبا world"`
- **THEN** the todo is stored with content `" world"`

#### Scenario: ASCII-only content passes through unchanged
- **WHEN** the agent calls `todo` with `action: "create"`, `key: "notes"`, `content: "Buy milk and eggs"`
- **THEN** the todo is stored with content `"Buy milk and eggs"`

#### Scenario: Update with non-ASCII content strips characters
- **WHEN** the agent calls `todo` with `action: "update"`, `key: "notes"`, `content: "Updated: meet at über café"`
- **THEN** the todo content is updated to `"Updated: meet at uber cafe"`

### Requirement: Todo storage is scoped per session
The `todo` tool SHALL derive its storage path from the current session ID, so each session maintains an independent todo list. The session ID SHALL be validated before being used in the filename.

#### Scenario: Todos created under one session are isolated from another
- **WHEN** a todo is created under session A and the list is read under session B
- **THEN** session B's list does not contain the todo created under session A

#### Scenario: Session ID is validated before use in the filename
- **WHEN** the tool resolves the storage path from a session ID
- **THEN** the session ID is validated with `assertSessionId` before being used in the filename

### Requirement: Todo tool falls back to shared storage without session context
When no session context is available, the `todo` tool SHALL fall back to the shared `todo.json` storage path so single-session usage is unaffected.

#### Scenario: No session context uses the shared file
- **WHEN** the `todo` tool is invoked without session context
- **THEN** it reads and writes the shared `todo.json` file

### Requirement: Todo tool API remains unchanged
The `todo` tool SHALL keep its public API unchanged: no `session` field is added to the input schema, and the `{ ok, ... }` response shape is preserved. The session ID is resolved internally from harness context.

#### Scenario: API shape is unchanged
- **WHEN** the `todo` tool is invoked with the existing input shape
- **THEN** the response shape is unchanged and no `session` field is required in the input

### Requirement: Concurrent calls within a session are serialized
The `todo` tool SHALL keep its read-modify-write mutex so concurrent calls within a session are serialized.

#### Scenario: Concurrent calls within a session are serialized
- **WHEN** multiple `todo` operations run concurrently within the same session
- **THEN** they are serialized by the mutex and no state is lost
