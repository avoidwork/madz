# Tasks

## 1. Relay: no-op guard for resize control frames

- [ ] 1.1 In `src/web/sshServer.js`, track the PTY's current dimensions in a closure variable initialized from the spawn `cols`/`rows`, and in the resize control-frame branch skip `shell.resize()` when the clamped dimensions equal the current dimensions; update the tracked dimensions after a successful resize. Verify: unit test asserts `shell.resize` is NOT called when a resize frame matches the current PTY size, and IS called (with updated tracking) when it differs.
- [ ] 1.2 Add a unit test in `tests/unit/web/sshServer.test.js` for the no-op guard: send a resize frame equal to the spawn dimensions and assert `shell.resize` was not called and `shell.write` was not called; then send a differing frame and assert `shell.resize` was called with the new dimensions. Verify: `node --test tests/unit/web/sshServer.test.js` passes.

## 2. Client: send the fitted grid on connect

- [ ] 2.1 In `web/index.html`, send a JSON resize control frame (`{"type":"resize","cols":term.cols,"rows":term.rows}`) from `ws.onopen` so the PTY is resized to the fitted grid on every connect and reconnect. Verify: manual check — open the relay, confirm the Ink TUI renders at the browser's full width with no 80-column wrap; the existing `term.onResize` live path is unchanged.

## 3. Verification

- [ ] 3.1 Run the web relay unit tests and lint: `node --test tests/unit/web/sshServer.test.js` and `npm run lint`. Verify: both pass.

## Workflow follow-up

- Archive this change after the PR merges.