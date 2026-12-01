# Tasks

## 1. Persist client information

- [ ] 1.1 Extend `_persistTokens()` in `src/mcp/authProvider.js` to write a store object keyed by server name containing both `tokens` and `clientInformation`, and verify the store file contains both fields after a save
- [ ] 1.2 Modify `saveClientInformation()` in `src/mcp/authProvider.js` to persist the client info to the token store (keyed by server name) via the `_persistTokens()` write path, and verify the store file contains the client info after the call
- [ ] 1.3 Extend `_loadTokens()` in `src/mcp/authProvider.js` to restore `this._clientInformation` from the store entry for `this._serverName`, mirroring how `this._tokens` is restored, and verify `clientInformation()` returns the loaded value on a fresh provider instance

## 2. Regression test

- [ ] 2.1 Add a regression test that calls `saveClientInformation()`, constructs a fresh provider instance, and asserts `clientInformation()` returns the persisted client info (simulating a restart), and verify the test passes
- [ ] 2.2 Run `npm run test` and `npm run coverage` and verify no regressions
