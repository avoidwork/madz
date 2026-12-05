# Tasks

## 1. Implement device flow in the provider

- [ ] 1.1 Implement the device-flow branch in `prepareTokenRequest(scope)` in `src/tools/mcp/authProvider.js`: when `flow === "device"`, discover authorization server metadata from the MCP server URL (RFC 9728 then RFC 8414 via `discoverMetadata`), fail loudly if no `device_authorization_endpoint` is advertised, request a device code via `requestDeviceCode`, surface `verification_uri` + `user_code` via a registered callback (defaulting to a clarify prompt or console print), poll via `pollDeviceToken`, and return `URLSearchParams` with `grant_type=urn:ietf:params:oauth:grant-type:device_code` and `device_code`. Verify with `npm run test`.
- [ ] 1.2 Handle multi-authorization-server metadata: when RFC 9728 metadata advertises multiple `authorization_servers`, select the one advertising the `device_authorization_endpoint`. Verify with `npm run test`.
- [ ] 1.3 Verify the MCP server URL passthrough in `src/tools/index.js` (already wired as `serverUrl`) and the `flow` enum in `src/config/schemas/mcp.js` (already includes `"device"`). Verify with `npm run test`.

## 2. Write unit tests

- [ ] 2.1 Extend `tests/unit/mcp/authProvider.test.js` with device-flow unit tests covering metadata discovery, device code request, the returned `URLSearchParams` (grant_type and device_code), and the fail-loudly case when no device endpoint is advertised. Verify with `npm run test`.

## 3. Write integration test

- [ ] 3.1 Extend `tests/integration/mcp/authProvider.test.js` with an end-to-end device-flow integration test against a mock authorization server advertising a `device_authorization_endpoint`. Verify with `npm run test`.

## 4. Verify

- [ ] 4.1 Run `npm run test`, `npm run lint`, and `npm run coverage` and confirm all pass.

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
