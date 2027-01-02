# Design

## Context

See proposal.md - Why. The engine transport's `createTransportAuthenticate()` in `src/engine/transportAuth.js` currently implements only the `apikey` mode (`Bearer AUTH_API_KEY`) and the accept-all `none` (dev) mode. The `engine-transport` spec requires both `jwt` and `apikey` auth modes. The `authenticate` callback is already invoked with `req.headers` by `src/engine/transport.js` (line 125) and wired via `createTransportAuthenticate()` in `index.js` `startEngineTransport()` (line 330), so no changes to those files are required.

## Goals / Non-Goals

- **Goals:** Add a JWT verification path to `createTransportAuthenticate()` that resolves credentials from environment variables at call time, verifies the Bearer token against a JWKS endpoint, and enforces the audience and issuer claims. Preserve the existing `apikey` and `none` (dev) modes.
- **Non-Goals:** No changes to `src/engine/transport.js` or `index.js`. No new secrets in config. No new dependency.

## Decisions

- **Reuse `jose` rather than adding a dependency.** The project already depends on `jose` (^6.3.0) and uses it in `src/tools/poppy/verify.js` for JWT verification (`jwtVerify`, `createRemoteJWKSet`/`createLocalJWKSet`, `importJWK`). Reusing it keeps the auth surface consistent and avoids a new dependency.
- **Resolve credentials from environment variables at call time.** Following the existing `apikey` pattern and AGENTS.md §4.2, the JWKS URI, audience, and issuer are read from `process.env` inside the `authenticate` callback, never captured at construction or stored in config. This keeps secrets out of the config surface.
- **Auth mode selection.** When JWT env vars are present (a JWKS URI is set), the callback verifies the Bearer token as a JWT. When only `AUTH_API_KEY` is set, it uses the existing apikey path. When neither is set, it accepts every connection (`none` dev mode). This preserves backward compatibility.
- **JWKS fetch failure handling.** A failure to fetch or verify against the JWKS endpoint rejects the connection (returns `false`) rather than throwing an uncaught error, so a transient JWKS outage does not crash the transport.
- **Audience and issuer enforcement.** `jwtVerify` is called with `{ issuer, audience }` options so the `iss` and `aud` claims are enforced by the library, matching the pattern in `src/tools/poppy/verify.js`.

## Risks / Trade-offs

- [JWKS endpoint unreachable at connection time] → The callback catches verification/fetch errors and returns `false` (reject), so the transport does not crash; the connection is refused until the endpoint is reachable.
- [Environment variables not set for JWT mode] → The callback falls back to the `apikey`/`none` modes, so an unconfigured transport does not break.
- [Token with weak algorithm] → `jose` `jwtVerify` rejects tokens with weak algorithms by default; no additional configuration needed.

## Migration Plan

No migration required. The change is additive: existing `apikey` and `none` behavior is preserved, and the JWT path activates only when the JWT env vars are set.

## Open Questions

None.
