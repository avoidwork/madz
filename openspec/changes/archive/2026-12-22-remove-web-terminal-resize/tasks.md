# Tasks

## 1. Server-side removal

- [ ] 1.1 Remove the resize control-frame branch from the `ws.on("message")` handler in `src/web/sshServer.js` so all incoming data is written to the shell as raw input, and verify `src/web/sshServer.js` contains no `resize` reference and the handler is a single `shell.write(data)` call.
- [ ] 1.2 Remove the now-unused `resize` method from the PTY mock in `tests/unit/web/sshServer.test.js` and verify the mock no longer defines `resize`.

## 2. Client-side removal

- [ ] 2.1 Remove the `term.onResize` control-frame sender from `web/index.html` and verify `web/index.html` contains no `onResize` or `{ type: "resize"` reference while the `fitTerminal`/`ResizeObserver`/window-resize visual refit remains.

## 3. Test update

- [ ] 3.1 Update the "handles a resize control message" test in `tests/unit/web/sshServer.test.js` to assert a JSON resize frame is written to the shell as raw input (no `shell.resize` call), and verify the updated test passes via `npm test`.

## 4. Verification

- [ ] 4.1 Run `npm run lint` and `npm run coverage` and verify all pass with no regressions.
- [ ] 4.2 Start the app and verify it boots without errors and the web terminal connects.

## Workflow follow-up

- Commit and push the OpenSpec change and implementation.
- Open a pull request for the `fix/remove-web-terminal-resize` branch.
- Archive the change after review requirements are satisfied.
- Update the PR and post the audit result comment.
