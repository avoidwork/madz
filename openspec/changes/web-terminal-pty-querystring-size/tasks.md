# Tasks: PTY size via querystring on the web terminal WebSocket

## 1. Server: parse and apply terminal dimensions

- [x] 1.1 Add exported `parseTerminalSize(searchParams)` helper to `src/web/sshServer.js` — integer coercion via `parseInt`, clamping cols to [20, 512] and rows to [5, 128], defaults 80/24 on missing/NaN. Verify: helper returns correct objects for valid, missing, invalid, and out-of-range inputs (covered by 1.3 tests).
- [x] 1.2 Wire the helper into the `wss.on("connection", (ws, req) => ...)` handler — parse `req.url` with `new URL(req.url, "http://localhost").searchParams` and pass the result as `cols`/`rows` to `pty.spawn`, replacing the hard-coded 80/24. Verify: existing relay tests still pass unchanged (no-querystring connections keep 80x24).
- [x] 1.3 Extend the web relay tests with a mocked `pty` asserting spawn dimensions: valid passthrough (`cols=120&rows=40` → 120x40), missing querystring → 80x24, invalid values (`cols=abc`, `rows=xyz`) → 80x24, above-ceiling (`cols=99999&rows=99999`) → 512x128, below-floor (`cols=1&rows=1`) → 20x5. Verify: `npm test` passes with the new cases and fails if clamping is removed.

## 2. Client: send fitted dimensions on connect

- [x] 2.1 Update `web/index.html` — capture `term.cols`/`term.rows` after the initial `fit()` (following `document.fonts.ready`), let page-level `location.search` cols/rows take precedence, append `?cols=<n>&rows=<n>` to the WebSocket URL in `connect()`, and reuse the captured dimensions on reconnect. Verify: manual check — page connects with the rendered grid size in the WS URL; dropping the connection reconnects with the same querystring.

## 3. Integration verification

- [ ] 3.1 Run the scoped test suite, lint, and coverage; confirm the application starts. Verify: `npm test`, `npm run lint`, `npm run coverage` pass and the server boots without errors.

## Workflow follow-up

- Archive this change via the openspec-archive-change workflow after implementation and audit.