# Spec: tui-projections

## Purpose

Defines config-driven state channel rendering in the TUI: projection configuration, renderer registry, validation, and read-only semantics.

## ADDED Requirements

### Requirement: Projection Configuration
The system SHALL accept an optional `tui.projections` array where each entry declares `{ channel: string, renderer: string, position: string }`. When absent or empty, no extra projections are rendered.

#### Scenario: No projections configured
- **WHEN** `tui.projections` is absent or empty
- **THEN** the TUI renders exactly as before

#### Scenario: Valid projection registered
- **WHEN** a projection declares `{ channel: "subagents", renderer: "list", position: "right" }`
- **THEN** the projection is registered and reads the `subagents` channel at render time

### Requirement: Built-in Renderers
The system SHALL provide four built-in renderers: `list`, `meter`, `json`, `text`. Each transforms the channel value into a displayable string.

#### Scenario: Unknown renderer produces warning
- **WHEN** a projection declares an unknown renderer
- **THEN** a warning is logged and the projection is skipped (no crash)

### Requirement: Unknown Channel Handling
A projection pointing at a channel absent from agent state SHALL render empty, not error.

#### Scenario: Absent channel renders empty
- **WHEN** a projection's channel is not present in the current state
- **THEN** the projection renders an empty string

### Requirement: Read-Only Semantics
Projections SHALL NOT mutate agent state. The projection module exposes a read interface only.

#### Scenario: Rendering does not mutate state
- **WHEN** a projection renders a channel value
- **THEN** the state object is unchanged after rendering

### Requirement: Multiple Projections Per Channel
Multiple projections MAY point at the same channel. Each renders independently.

#### Scenario: Two projections on one channel
- **WHEN** two projections declare the same channel with different renderers
- **THEN** both render independently without conflict