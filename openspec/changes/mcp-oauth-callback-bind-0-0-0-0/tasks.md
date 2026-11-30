# Tasks

## 1. Change the default callback bind host

- [ ] 1.1 In `src/mcp/authProvider.js`, change the constructor fallback `this._callbackHost = options.callbackHost ?? "127.0.0.1";` to use `"0.0.0.0"` and update the JSDoc `@param {string} [options.callbackHost]` default note. Verify the default is `0.0.0.0` and the `redirectUrl` getter still maps `0.0.0.0` to `localhost`.

## 2. Update the regression test

- [ ] 2.1 In `tests/unit/mcp/authProvider.test.js`, update the "binds to loopback by default and aligns the redirect URL" test to assert `address.address === "0.0.0.0"` and that the redirect URL resolves to `http://localhost:<port>/callback`. Verify the test passes.

## 3. Update documentation

- [ ] 3.1 In `docs/FEATURES.md`, update the `callbackHost` default from `127.0.0.1` to `0.0.0.0` and adjust the surrounding container/host bridge guidance. Verify the doc states the new default.
- [ ] 3.2 In `config.yaml`, update the `mcp:` comment wording to reflect the new default. Verify the comment is accurate.

## 4. Verify no regressions

- [ ] 4.1 Run `npm run test` and verify all tests pass, including `config_loader.test.js` and `config/schemas/mcp.test.js`.
- [ ] 4.2 Run `npm run coverage` and verify coverage is maintained.

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
