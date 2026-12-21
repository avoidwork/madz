# Design

## Context

See proposal.md - Why. The `web/index.html` frontend already imports and loads the `FitAddon` (`@xterm/addon-fit`, vendored at `web/vendor/addon-fit.mjs`). The `fit` instance is created and `fit.fit()` is called once on load. The `#terminal` div is already styled `width: 100%; height: 100%`, so the container fills the viewport; only the refit-on-resize is missing.

## Goals / Non-Goals

**Goals:**
- Add a `window` resize listener that calls `fit.fit()` so the terminal refits to fill the user's window.
- Debounce the handler to avoid excessive refits during rapid resizing.

**Non-Goals:**
- No changes to the WebSocket protocol or server-side relay code.
- No new dependencies.
- No CSS changes to the `#terminal` container.

## Decisions

- **Window resize listener over ResizeObserver:** A `window` resize listener is the simpler and sufficient approach for a full-viewport terminal. A `ResizeObserver` on the container would be more robust but is unnecessary here since the terminal fills the viewport.
- **Debounce the handler:** Debouncing avoids excessive refits during rapid window resizing while remaining simple. A short debounce window (e.g., 100ms) is sufficient.

## Risks / Trade-offs

- [Rapid resizing causes many refits] → Debounce the handler to coalesce resize events.
- [Resize event fires before terminal is open] → The handler is registered after the initial `fit.fit()` call, so the terminal is already open.
