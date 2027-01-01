# Spec: tui-todo-dashboard

## Purpose

Defines the real-time todo progress dashboard: configuration toggle, rendering semantics, progress computation, and read-only constraints.

## ADDED Requirements

### Requirement: Dashboard Toggle
The system SHALL accept a `tui.todoDashboard` boolean (default `true`). When false, the dashboard panel is absent.

#### Scenario: Toggle off
- **WHEN** `tui.todoDashboard` is false
- **THEN** no todo dashboard is rendered

#### Scenario: Toggle on (default)
- **WHEN** `tui.todoDashboard` is true or absent
- **THEN** the todo dashboard is available

### Requirement: Todo Item Rendering
Each todo item SHALL display its key/content and its status (pending, in progress, complete). The status SHALL be visually distinct.

#### Scenario: Items render with status
- **WHEN** the todo list contains items with mixed statuses
- **THEN** each item shows its status indicator

### Requirement: Progress Ratio
The dashboard SHALL compute and display the ratio of complete items to total items.

#### Scenario: Progress computed correctly
- **WHEN** 3 of 5 items are complete
- **THEN** the progress indicator shows 60%

#### Scenario: Empty list
- **WHEN** the todo list is empty
- **THEN** the dashboard renders an empty state, not an error

### Requirement: Read-Only
The dashboard SHALL NOT modify the todo list. Rendering is a pure read of agent state.

#### Scenario: Rendering does not mutate
- **WHEN** the dashboard renders
- **THEN** the todo state is unchanged

### Requirement: Height Bounding
The dashboard SHALL bound its rendered height to the available terminal space, truncating with an overflow indicator when the list exceeds the available rows.

#### Scenario: Long list truncated
- **WHEN** the todo list has more items than available rows
- **THEN** only the first N items are shown with an overflow indicator