# Proposal

## Why

The MCP OAuth2 auth provider's `prepareTokenRequest` hook is unimplemented for the device flow, so authentication against an MCP server's own authorization server does not work through the SDK's flow for servers that require the OAuth 2.0 Device Authorization Grant (RFC 8628). Some MCP servers (e.g. GitHub, Higgsfield) advertise a `device_authorization_endpoint` and require device-code login, which the current PKCE-only provider cannot complete.

## What Changes

- Implement the device flow inside the provider's `prepareTokenRequest(scope)` hook (Option A) in `src/tools/mcp/authProvider.js`.
- When `flow: "device"` is configured, `prepareTokenRequest` discovers authorization server metadata from the MCP server URL (RFC 9728 protected-resource metadata then RFC 8414 authorization-server metadata), requests a device code, surfaces `verification_uri` + `user_code` to the user via a registered callback, polls until approved/denied/expired, and returns `URLSearchParams` with `grant_type=urn:ietf:params:oauth:grant-type:device_code` and `device_code`.
- If device flow is requested but no `device_authorization_endpoint` is advertised, fail loudly with a clear, actionable error (no silent fallback to `authorization_code`).
- Reuse the existing, tested device-flow primitives in `src/tools/poppy/oauth.js` (`discoverMetadata`, `requestDeviceCode`, `pollDeviceToken`, verification-URI host check).
- Device flow is opt-in via `flow: "device"`; the existing browser/PKCE and non-interactive behavior remains the default.
- When multiple `authorization_servers` are advertised in RFC 9728 metadata, select the one that advertises the `device_authorization_endpoint`.

## Capabilities

### New Capabilities
- `mcp-oauth-device-flow`: Provides an opt-in OAuth 2.0 Device Authorization Grant (RFC 8628) flow for MCP servers, so a user can complete authorization on a separate device and the provider can exchange the device code for tokens through the SDK's flow.

### Modified Capabilities
- (none)

## Impact

- `src/tools/mcp/authProvider.js` — implement `prepareTokenRequest(scope)` device-flow branch.
- `src/tools/poppy/oauth.js` — reuse existing primitives (no changes expected).
- `src/tools/index.js` — verify server URL passthrough (already wired as `serverUrl`).
- `src/config/schemas/mcp.js` — verify `flow` enum includes `"device"` (already present).
- `tests/unit/mcp/authProvider.test.js` — extend with device-flow unit tests.
- `tests/integration/mcp/authProvider.test.js` — extend with device-flow integration test.

## Non-goals

- Making device flow the default (it is opt-in to avoid breaking servers that do not advertise device auth).
- Adding new npm packages (existing primitives are reused).
- Changing the browser/PKCE flow or the non-interactive default behavior.
