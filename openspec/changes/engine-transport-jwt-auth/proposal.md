# Proposal

## Why

The engine WebSocket transport does not implement the JWT auth mode. `src/engine/transportAuth.js` `createTransportAuthenticate()` only checks `AUTH_API_KEY` (Bearer) or accepts every connection when unset, so the `engine-transport` spec's "Authentication" requirement — which requires the transport to authenticate clients using the project's existing auth modes (jwt, apikey) — is only partially satisfied. This is a spec deviation from the headless engine PRs.

## What Changes

- Extend `createTransportAuthenticate()` in `src/engine/transportAuth.js` to support the `jwt` auth mode alongside the existing `apikey` and `none` (dev) modes.
- When JWT auth is configured via environment variables (a JWKS URI, an expected audience, and an expected issuer), the returned authenticate callback parses the `authorization` header's Bearer token and verifies it against the JWKS endpoint, enforcing the `audience` and `issuer` claims.
- Reuse the project's existing JWT verification utilities from the `jose` library (already a dependency; `src/tools/poppy/verify.js` demonstrates `jwtVerify`, `createRemoteJWKSet`/`createLocalJWKSet`, and `importJWK`).
- Credentials are resolved from environment variables at connection (call) time — never stored in config or captured at construction.
- Add unit tests to `tests/unit/engine/transportAuth.test.js` covering valid JWT acceptance, audience mismatch rejection, issuer mismatch rejection, invalid signature rejection, and missing header rejection.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `engine-transport`: The "Authentication" requirement now requires the transport to authenticate clients using both the `jwt` and `apikey` auth modes, with JWT verification against a JWKS endpoint and enforcement of the audience and issuer claims.

## Impact

- `src/engine/transportAuth.js` — `createTransportAuthenticate()` gains the JWT verification path.
- `openspec/specs/engine-transport/spec.md` — "Authentication" requirement and scenarios updated to cover the JWT mode.
- Tests in `tests/unit/engine/transportAuth.test.js`.
- No new dependency: `jose` is already a project dependency.

## Non-goals

- No changes to `src/engine/transport.js` or `index.js` wiring — the `authenticate` callback already receives `req.headers`.
- No new secrets in config; credentials come only from environment variables.
- No changes to the `apikey` or `none` (dev) auth modes.
