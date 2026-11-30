# Proposal

## Why

The mcp tool's OAuth callback server binds to `127.0.0.1` by default, which breaks the OAuth browser auth flow in the Docker runtime deployment. The runtime is a container and the callback server runs inside it, so it must bind to `0.0.0.0` for host-to-container port forwarding to work. The host browser cannot reach a loopback-bound callback server through a forwarded port, so the OAuth flow cannot complete.

## What Changes

- Change the default callback bind host in `src/mcp/authProvider.js` from `127.0.0.1` to `0.0.0.0`.
- Update the `callbackHost` JSDoc default note to reflect `0.0.0.0`.
- Update the regression test in `tests/unit/mcp/authProvider.test.js` to assert the new default and that the redirect URL still resolves to `localhost`.
- Update `docs/FEATURES.md` and the `config.yaml` comment to state the new default.
- The `callbackHost` option semantics are unchanged — an explicitly configured value is still honored.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `mcp-oauth-browser-flow`: The "Callback server binds to loopback" requirement changes from binding to the loopback interface by default to binding to all interfaces (`0.0.0.0`) by default, while keeping the redirect URL consistent with the bound address.

## Impact

- `src/mcp/authProvider.js` — change the default bind host fallback and JSDoc.
- `tests/unit/mcp/authProvider.test.js` — update the default-bind regression test.
- `docs/FEATURES.md` — update `callbackHost` default documentation.
- `config.yaml` — update the comment wording.
- No API or dependency changes. Binding to `0.0.0.0` exposes the unauthenticated callback endpoint on all interfaces; the flow must still validate the `state` parameter to prevent CSRF.

## Non-goals

- No change to the `callbackHost` option semantics or the `server.listen` call, which already honors `_callbackHost`.
- No change to the `redirectUrl` getter's `0.0.0.0` → `localhost` mapping.
- No change to the `src/config/schemas/mcp.js` schema (which has no default for `callbackHost`).
