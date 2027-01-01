# Proposal

## Why

The TUI currently exposes fixed panels for conversations, skills, memories, settings, sessions, projects, subagents, and system info. However, the LangGraph agent's state contains dynamic channels (`todos`, `reports`, `sandbox`) that evolve during execution with no way to observe them in real-time. Users need a generic mechanism to visualize arbitrary state channels without modifying the TUI for each new channel.

## What Changes

- Add a new `StateProjectionPanel` component that renders state channel values using pluggable renderers.
- Add a projection registry module with built-in renderers for `todos`, `reports`, and `sandbox` channels.
- Support config-driven projection definitions (`tui.projections`) for user-defined state keys.
- Integrate the panel into the existing tab navigation system via a new `PROJECTIONS` panel type.
- Wire real-time state updates from `values` stream events to the projection panel.
- Provide a default JSON renderer with sanitization, truncation, and deny-list redaction for unregistered keys.

## Capabilities

### New Capabilities

- `tui-state-projections`: Generic state channel visualization in the TUI — projection registry, built-in renderers, config-driven extensions, real-time updates from stream values, default JSON renderer with security sanitization.

### Modified Capabilities

(none)

## Impact

- **New files:** `src/tui/stateProjectionPanel.js`, `src/tui/stateProjections.js`
- **Modified files:** `src/tui/panels.js` (add PROJECTIONS enum), `src/tui/app.js` (panel routing + state prop), `src/tui/conversationArea.js` (pass values to projections)
- **Config schema:** New `tui.projections` and `tui.projectionDenyList` fields
- **Dependencies:** None — uses existing Ink/React infrastructure
- **Tests:** New unit tests for projection registry, default renderer, and panel component

## Non-goals

- No sidebar layout — uses the existing full-panel view pattern.
- No dynamic module loading or arbitrary code execution from config.
- No modification to existing panels (subagentsPanel, memoryPanel, etc.).
- No new npm packages.