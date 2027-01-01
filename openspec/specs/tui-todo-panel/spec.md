# tui-todo-panel Specification

## Purpose

Renders the agent's todo tool state as a real-time progress dashboard in the
TUI, so users can see the agent's plan and progress at a glance with
pending/in-progress/completed status indicators instead of scrolling the
conversation.

## Requirements

### Requirement: Live todo progress panel
The TUI SHALL provide a todo panel that renders the agent's current todo list
with a status indicator for each item: completed, in-progress, or pending.
The panel SHALL update live as the agent calls the todo tool during a turn,
without polling or manual refresh.

#### Scenario: Panel renders mixed statuses
- **WHEN** the todo list contains completed, in-progress, and pending items
- **THEN** the panel renders each item with its key, content, and a visually
  distinct status indicator for its state

#### Scenario: Panel updates during streaming
- **WHEN** the agent calls the todo tool while a turn is streaming
- **THEN** the panel reflects the new todo state without the user taking any
  action

#### Scenario: Empty todo list
- **WHEN** the todo panel is opened and no todos exist
- **THEN** the panel renders an empty state message instead of an empty list

### Requirement: Aggregate progress summary
The todo panel SHALL display an aggregate progress summary showing the count
of completed todos over the total and the completion percentage.

#### Scenario: Partial completion
- **WHEN** 3 of 10 todos are completed
- **THEN** the summary shows 3/10 and 30%

#### Scenario: All complete
- **WHEN** every todo is completed
- **THEN** the summary shows the full count and 100%

### Requirement: Long list handling
The todo panel SHALL remain usable with long todo lists: completed items SHALL
be collapsible, and the list SHALL scroll within the panel viewport when it
exceeds the available height.

#### Scenario: More than 20 items
- **WHEN** the todo list contains more than 20 items
- **THEN** the panel renders without overflowing the viewport and the user can
  scroll through the list

#### Scenario: Collapse completed items
- **WHEN** the user toggles the collapse control
- **THEN** completed items are hidden from the list and the aggregate summary
  still reflects them

### Requirement: Panel navigation
The TUI SHALL provide navigation to and from the todo panel: a global keyboard
shortcut SHALL toggle the panel view, a slash command SHALL open it, and
Escape SHALL return to the conversation view. Opening the panel SHALL NOT
interrupt an in-flight stream.

#### Scenario: Keyboard toggle
- **WHEN** the user presses the todo panel shortcut key
- **THEN** the todo panel view opens, and pressing it again returns to the
  previous view

#### Scenario: Slash command
- **WHEN** the user submits the todos slash command
- **THEN** the todo panel view opens without interrupting a streaming turn

#### Scenario: Escape returns to conversation
- **WHEN** the todo panel is active and the user presses Escape
- **THEN** the conversation view is restored

### Requirement: Sanitized todo content
All todo content rendered by the panel SHALL be sanitized so terminal control
characters (including escape and CSI sequences) cannot be injected into the
terminal.

#### Scenario: Crafted content with escape sequences
- **WHEN** a todo's content contains ANSI escape or control characters
- **THEN** the rendered output contains no control characters and the terminal
  state is unaffected

### Requirement: Todo state derived from tool events
The TUI SHALL derive the todo panel state from todo tool stream events: full
list snapshots SHALL replace the rendered state, and targeted mutations
(create/update/complete/delete) SHALL be applied to the affected item.
Malformed or missing event payloads SHALL be ignored without crashing the TUI.

#### Scenario: Snapshot replaces state
- **WHEN** a todo tool event carries a full todo list
- **THEN** the panel state is replaced by that list

#### Scenario: Targeted mutation
- **WHEN** a todo tool event reports a single completed key
- **THEN** only that item's status changes in the panel state

#### Scenario: Malformed payload
- **WHEN** a todo tool event carries a malformed or missing payload
- **THEN** the panel state is unchanged and the TUI continues normally

### Requirement: Panel state resets on new session
The todo panel state SHALL reset when a new session starts, so the panel never
shows a previous session's todos.

#### Scenario: New session clears the panel
- **WHEN** the user starts a new session after todos existed
- **THEN** the todo panel shows the empty state
