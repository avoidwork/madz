# Proposal

## Why

The web relay terminal frontend (`web/index.html`) renders at a tiny fixed size and does not respond to window resizing. The `#terminal` div is already styled at `width: 100%; height: 100%`, but `fit.fit()` is only called once on load with no resize handler, so the terminal never adapts to the browser window. The terminal is the primary interface for the web relay, so it must fill the user's window.

## What Changes

- Add a `window.addEventListener("resize", ...)` handler in `web/index.html` that calls `fit.fit()` on every resize.
- Debounce the resize handler to avoid excessive refits during rapid window resizing.
- Preserve the existing initial `fit.fit()` call on load and all existing WebSocket handling.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-ssh-terminal`: The terminal frontend SHALL refit to fill the browser window on window resize, in addition to the initial fit on load.

## Impact

- `web/index.html` — add the resize handler after the initial `fit.fit()` call.
- No new dependencies (`@xterm/addon-fit` is already vendored at `web/vendor/addon-fit.mjs`).
- No changes to the WebSocket protocol or server-side relay code.

## Non-goals

- No changes to the WebSocket protocol or server-side relay code.
- No new dependencies.
- No CSS changes to the `#terminal` container (already `width: 100%; height: 100%`).
