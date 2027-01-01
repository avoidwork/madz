# Spec: TUI State Projections

## Purpose

Provides a generic mechanism to visualize arbitrary LangGraph agent state channels in the TUI through pluggable renderers, with real-time updates from stream values events.

## Requirements

### R1: Projection Registry

The system SHALL maintain a projection registry that maps state channel keys to renderer functions.

- The registry SHALL support lookup by key via `getProjection(key)`.
- The registry SHALL support programmatic registration via `registerProjection(key, renderer)`.
- The registry SHALL enumerate all registered projections via `getAllProjections()`.
- Built-in projections SHALL be registered at module initialization.
- Config-driven projections SHALL be merged at initialization; built-in projections take precedence over config entries with the same key.

### R2: Built-In Renderers

The system SHALL provide built-in renderers for the following state channels:

- **`todos`**: Renders todo items as a checklist showing status (complete/incomplete) and content text.
- **`reports`**: Renders report entries showing title, status, and timestamp.
- **`sandbox`**: Renders sandbox state showing status and resource information.

Each renderer SHALL be a pure function accepting the state value and returning renderable content (array of text lines or structured data).

### R3: Default JSON Renderer

For state keys without a registered renderer, the system SHALL provide a default JSON renderer that:

- Produces formatted JSON output (indented with 2 spaces).
- Truncates output exceeding 10KB with a `[...truncated]` indicator.
- Handles circular references without crashing (uses safe serialization).
- Returns `null` or empty content for `null`/`undefined` state values.

### R4: Security Sanitization

All rendered content SHALL be sanitized before display:

- All text output SHALL pass through terminal sanitization (strip C0/C1 control characters).
- Keys matching the deny list SHALL render their values as `[REDACTED]`.
- The default deny list SHALL include: `credentials`, `secrets`, `apiKey`, `token`, `password`.
- The deny list SHALL be configurable via `tui.projectionDenyList` in config.

### R5: Config-Driven Projections

Users SHALL be able to define custom projections in config:

- Config field: `tui.projections` — an array of `{ key: string, label: string }` objects.
- Config-defined projections SHALL use the default JSON renderer.
- Invalid config entries (missing key, non-string values) SHALL be logged and skipped.
- The system SHALL cap user-defined projections at 10 entries.

### R6: Panel Integration

The projection panel SHALL integrate into the existing TUI panel system:

- A `PROJECTIONS` panel type SHALL be added to the PANELS enum.
- The panel SHALL appear in tab navigation order.
- The panel SHALL display a selectable list of available projections.
- Selecting a projection SHALL render its content using the registered renderer.
- The panel SHALL handle empty/missing state gracefully (show "No data" indicator).

### R7: Real-Time Updates

The projection panel SHALL update in real-time:

- State values SHALL be received from `values` stream events.
- The panel SHALL re-render when new state values arrive for the currently selected projection.
- Updates SHALL be debounced (minimum 33ms between re-renders) to prevent flickering.

### R8: Panel Navigation

The projection panel SHALL support standard panel navigation:

- Escape key SHALL return to the conversation view.
- Arrow keys SHALL navigate the projection list.
- Enter/Space SHALL select a projection and show its detail view.
- The panel SHALL respect terminal window resizing.