# Tasks

## 1. Separate the callback bind IP from the redirect host

- [x] 1.1 In `src/mcp/authProvider.js`, add a `callbackIp` option (default `0.0.0.0`) used as the bind address in `server.listen`, and keep `callbackHost` (default `localhost`) as the redirect URL host. Update the JSDoc `@param` notes for both.

## 2. Update the regression test

- [x] 2.1 In `tests/unit/mcp/authProvider.test.js`, update the bind test to assert `address.address === "0.0.0.0"` and that the redirect URL resolves to `http://localhost:<port>/callback`. Add a test verifying `callbackIp` and `callbackHost` are independent.

## 3. Update documentation

- [x] 3.1 In `docs/FEATURES.md`, document that `callbackIp` defaults to `0.0.0.0` (bind) and `callbackHost` defaults to `localhost` (redirect URL host), and that they are separate.
- [x] 3.2 In `config.yaml`, update the `mcp:` comment wording to reflect the new `callbackIp`/`callbackHost` defaults.

## 4. Verify no regressions

- [x] 4.1 Run `npm run test` and verify all tests pass, including `config_loader.test.js` and `config/schemas/mcp.test.js`.
- [x] 4.2 Run `npm run coverage` and verify coverage is maintained.

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
