# tui-state-projections Specification

## Purpose

Provides a generic mechanism to visualize arbitrary LangGraph agent state channels in the TUI through pluggable renderers, with real-time updates from stream values events.

## Requirements

### Requirement: Projection Registry

The system SHALL maintain a projection registry that maps state channel keys to renderer functions.

- The registry SHALL support lookup by key via `getProjection(key)`.
- The registry SHALL support programmatic registration via `registerProjection(key, renderer)`.
- The registry SHALL enumerate all registered projections via `getAllProjections()`.
- Built-in projections SHALL be registered at module initialization.
- Config-driven projections SHALL be merged at initialization; built-in projections take precedence over config entries with the same key.

#### Scenario: Lookup built-in projection

- GIVEN the registry is initialized
- WHEN `getProjection("todos")` is called
- THEN it returns an entry with `label: "Todos"` and `builtin: true`

#### Scenario: Lookup unknown projection

- GIVEN the registry is initialized
- WHEN `getProjection("nonexistent")` is called
- THEN it returns `null`

### Requirement: Built-In Renderers

The system SHALL provide built-in renderers for the following state channels:

- **`todos`**: Renders todo items as a checklist showing status (complete/incomplete) and content text.
- **`reports`**: Renders report entries showing title, status, and timestamp.
- **`sandbox`**: Renders sandbox state showing status and resource information.

Each renderer SHALL be a pure function accepting the state value and returning an array of text lines.

#### Scenario: Render todos

- GIVEN a todos state value with items
- WHEN the todos renderer is invoked
- THEN it returns lines with status indicators (✓/○) and content text

#### Scenario: Render empty state

- GIVEN a null or empty state value
- WHEN any built-in renderer is invoked
- THEN it returns a "No data" indicator line

### Requirement: Default JSON Renderer

For state keys without a registered renderer, the system SHALL provide a default JSON renderer that:

- Produces formatted JSON output (indented with 2 spaces).
- Truncates output exceeding 10KB with a `[...truncated]` indicator.
- Handles circular references without crashing (uses safe serialization).
- Returns "No data" for `null`/`undefined` state values.

#### Scenario: Render circular reference

- GIVEN a state value with circular references
- WHEN the default renderer is invoked
- THEN it produces output without throwing, marking cycles as `[Circular]`

### Requirement: Security Sanitization

All rendered content SHALL be sanitized before display:

- All text output SHALL pass through terminal sanitization (strip C0/C1 control characters).
- Keys matching the deny list SHALL render their values as `[REDACTED]`.
- The default deny list SHALL include: `credentials`, `secrets`, `apiKey`, `token`, `password`.
- The deny list SHALL be configurable via `tui.projectionDenyList` in config.

#### Scenario: Redact sensitive key

- GIVEN a state value containing an `apiKey` field
- WHEN the default renderer is invoked
- THEN the apiKey value is replaced with `[REDACTED]`

### Requirement: Config-Driven Projections

Users SHALL be able to define custom projections in config:

- Config field: `tui.projections` — an array of `{ key: string, label: string }` objects.
- Config-defined projections SHALL use the default JSON renderer.
- Invalid config entries (missing key, non-string values) SHALL be logged and skipped.
- The system SHALL cap user-defined projections at 10 entries.

#### Scenario: Register config projection

- GIVEN a config with `tui.projections: [{ key: "custom", label: "Custom" }]`
- WHEN projections are merged
- THEN `getProjection("custom")` returns an entry using the default renderer

### Requirement: Panel Integration

The projection panel SHALL integrate into the existing TUI panel system:

- A `PROJECTIONS` panel type SHALL be added to the PANELS enum.
- The panel SHALL appear in tab navigation order.
- The panel SHALL display a selectable list of available projections.
- Selecting a projection SHALL render its content using the registered renderer.
- The panel SHALL handle empty/missing state gracefully (show "No data" indicator).

#### Scenario: Navigate to projections panel

- GIVEN the TUI is running
- WHEN the user navigates to the PROJECTIONS panel
- THEN the panel displays the list of available projections

### Requirement: Real-Time Updates

The projection panel SHALL update in real-time:

- State values SHALL be received from `values` stream events.
- The panel SHALL re-render when new state values arrive for the currently selected projection.
- Updates SHALL be debounced (minimum 33ms between re-renders) to prevent flickering.

#### Scenario: State update triggers re-render

- GIVEN a projection is selected and displayed
- WHEN new state values arrive via a values event
- THEN the displayed content updates after the debounce interval
