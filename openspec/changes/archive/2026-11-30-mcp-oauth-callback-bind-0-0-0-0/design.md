# Design

## Context

See proposal.md - Why. The mcp OAuth callback server binds to `127.0.0.1` by default, which breaks the browser auth flow in the Docker runtime. The fix is a one-line default change in `src/mcp/authProvider.js` plus test and documentation updates.

## Goals / Non-Goals

**Goals:**
- Change the default callback bind host to `0.0.0.0` so the host browser can reach the callback server through a forwarded container port.
- Keep the redirect URL consistent with the bound address (`0.0.0.0` → `localhost`).

**Non-Goals:**
- No change to the `callbackHost` option semantics — an explicitly configured value is still honored.
- No change to the `server.listen` call, which already honors `_callbackHost`.
- No change to the `src/config/schemas/mcp.js` schema.

## Decisions

**Decision: Change the default fallback in the constructor only.**
The constructor sets `this._callbackHost = options.callbackHost ?? "127.0.0.1";`. Change the fallback to `"0.0.0.0"`. This is the single source of the effective default, since the schema has no default for `callbackHost`.

- *Alternative considered:* Adding a default to the Zod schema (`callbackHost: z.string().default("0.0.0.0")`). Rejected because the schema is optional and the effective default already lives in `authProvider.js`; changing the schema would create two sources of truth.

**Decision: Keep the `redirectUrl` getter's `0.0.0.0` → `localhost` mapping.**
The getter already maps `0.0.0.0` to `localhost` for the redirect URI, so the redirect URL remains `http://localhost:<port>/callback`. No change needed.

**Decision: Update the regression test to assert the new default.**
The test "binds to loopback by default and aligns the redirect URL" must assert `0.0.0.0` and that the redirect URL resolves to `localhost`.

## Risks / Trade-offs

- [Binding to `0.0.0.0` exposes the unauthenticated callback endpoint on all interfaces] → The flow still validates the `state` parameter to prevent CSRF; the callback server is ephemeral and stopped after the flow completes.
- [Existing deployments that relied on the loopback default] → The `callbackHost` option remains available to explicitly bind to `127.0.0.1` if needed.
