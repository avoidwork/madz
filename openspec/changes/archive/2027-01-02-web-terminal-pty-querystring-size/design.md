# Design: PTY size via querystring on the web terminal WebSocket

## Context

`src/web/sshServer.js` creates an HTTP server (woodland static frontend) plus a `ws` WebSocketServer in `noServer` mode. The `upgrade` handler validates the path (`/ws` only), the Origin header, and the session cap, then calls `wss.handleUpgrade` and emits `connection` with `(ws, req)` — the request object, including its querystring, is already available in the connection handler but currently unused. The PTY is spawned with hard-coded `cols: 80, rows: 24`.

The client (`web/index.html`) is a single inline ES module using vendored xterm.js and the FitAddon. It fits the terminal after `document.fonts.ready`, observes resizes, and connects/reconnects over WebSocket with exponential backoff. Fitted dimensions (`term.cols`, `term.rows`) are computed but never used.

## Goals / Non-Goals

**Goals:**
- PTY dimensions settable per-connection via `/ws?cols=<n>&rows=<n>`.
- Strict validation: integer coercion, clamping (cols 20–512, rows 5–128), 80x24 defaults.
- Client sends fitted dimensions; page-level querystring overrides; reconnects reuse them.
- Unit-testable parsing logic.

**Non-Goals:**
- Live resize via WebSocket messages (`pty.resize`) — explicitly excluded by the existing "No resize control frame" spec requirement.
- Persisting size across sessions.
- Browser-side tests for the static frontend.

## Decisions

### 1. Parse in the connection handler, not the upgrade handler

The upgrade handler's job is gating (path, Origin, cap). Dimension parsing belongs in the `connection` handler, which already receives `req`. A small exported pure helper keeps it testable:

```js
export function parseTerminalSize(searchParams) {
  const clamp = (raw, min, max, fallback) => {
    const n = parseInt(raw, 10);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  };
  return {
    cols: clamp(searchParams.get("cols"), 20, 512, 80),
    rows: clamp(searchParams.get("rows"), 5, 128, 24),
  };
}
```

`parseInt` rejects floats and garbage (`"12.7"` → 12, `"abc"` → NaN → fallback). Clamping (not rejection) for out-of-range so a malformed client still gets a working terminal.

### 2. Clamp bounds sized for 4K

3840px ÷ ~7.5px/cell ≈ 512 cols; 2160px ÷ ~17px/cell ≈ 128 rows. Floors (20 cols, 5 rows) keep the terminal usable and prevent zero-size PTYs. Bounds prevent resource abuse from attacker-controlled input reaching `pty.spawn`.

### 3. Client connect timing

Connect only after the initial fit so dimensions are real: `document.fonts.ready.then(() => { fit(); connect(); })`. Precedence: page-level `location.search` cols/rows (validated through the same clamp semantics conceptually — server clamps anyway) over fitted `term.cols`/`term.rows`. Dimensions captured once into a module-level variable; `connect()` reuses it on reconnect. ResizeObserver/fit behavior otherwise unchanged (visual refit only; PTY size fixed at spawn per non-goal).

### 4. No protocol changes

The querystring is read once at spawn time. No new message types, no framing changes — the existing "No resize control frame" requirement stays satisfied.

## Risks / Trade-offs

- **Stale size on window resize:** PTY keeps spawn-time size until reconnect. Accepted — live resize is a separate future change.
- **Font-load failure:** if `fonts.ready` never resolves or fit fails, xterm stays 80x24 and the client still connects with those values — same as today's behavior.
- **Float querystring values:** `cols=12.7` truncates to 12 (then clamps to floor 20). Acceptable; integers are the contract.

## Migration Plan

None required — additive. Connections without querystring behave identically (80x24). Rollback is a revert of two files.

## Open Questions

None.