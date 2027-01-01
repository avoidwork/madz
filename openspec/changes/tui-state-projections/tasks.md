# Tasks: TUI State Projections

## Implementation Tasks

- [x] 1. Create `src/tui/stateProjections.js` — projection registry module with `getProjection(key)`, `registerProjection(key, renderer)`, `getAllProjections()`, built-in renderers for `todos`, `reports`, `sandbox`, and the default JSON renderer with safe serialization, truncation, sanitization, and deny-list redaction.
- [x] 2. Create `src/tui/stateProjectionPanel.js` — Ink/React panel component that displays a selectable list of projections and renders the selected projection's content. Supports `activeView`/`onViewChange` pattern, two-column layout on wide terminals, debounced state updates, and keyboard navigation.
- [x] 3. Update `src/tui/panels.js` — add `PROJECTIONS: "projections"` to the PANELS enum and include it in `getPanelOrder()`.
- [x] 4. Update `src/tui/app.js` — import and wire the StateProjectionPanel into the panel rendering chain, pass state values prop from the stream consumer.
- [x] 5. Add config schema support — accept `tui.projections` (array of `{key, label}`) and `tui.projectionDenyList` (array of strings) in the config loader, with validation and defaults.
- [x] 6. Create `tests/unit/tui/stateProjections.test.js` — unit tests for the registry (get/register/getAll), built-in renderers, default JSON renderer (truncation, cycle detection, sanitization, deny-list redaction), and config merging.
- [x] 7. Create `tests/unit/tui/stateProjectionPanel.test.js` — unit tests for the panel component (renders list, selects projection, handles empty state, respects activeView).