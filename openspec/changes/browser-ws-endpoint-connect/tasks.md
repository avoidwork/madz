# Tasks

## 1. Endpoint resolution

- [x] 1.1 Add `resolveBrowserWSEndpoint()` to `src/tools/browser/browser.js` — reads `process.env.BROWSER_WS_ENDPOINT`, validates the `ws://`/`wss://` scheme, returns `null` when unset, throws a clear error on any other value; verify with unit tests for unset, `ws://`, `wss://`, and malformed values
- [x] 1.2 Add JSDoc for the helper documenting its return contract and validation; verify `npm run lint` passes

## 2. Connect branch in launchBrowser

- [x] 2.1 Branch `launchBrowser()` in `src/tools/browser/browser.js` — when the endpoint resolves, call `puppeteer.connect({ browserWSEndpoint, timeout })`; otherwise keep the existing `puppeteer.launch()` path untouched; verify with unit tests that endpoint set routes to `connect()` and unset routes to `launch()`
- [x] 2.2 Wrap the connect call so an unreachable endpoint throws a clear error naming `BROWSER_WS_ENDPOINT`, logged via the existing `logger` without leaking the endpoint value; verify with a unit test stubbing a failing connect

## 3. Documentation

- [x] 3.1 Note the `BROWSER_WS_ENDPOINT` env var and the socat/SSH-tunnel caveat in the browser tool docs; verify the documented caveat matches the design's security notes

## 4. Verification

- [x] 4.1 Run `npm run test`, `npm run lint`, and `npm run coverage` and confirm no regressions in the existing browser and Poppy browser suites

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.