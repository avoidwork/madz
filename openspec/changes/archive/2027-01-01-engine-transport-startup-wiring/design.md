# Design

## Context

See proposal.md — Why. The transport adapter (`src/engine/transport.js`) and its config schema (`src/config/schemas/engine.js`) already exist and are unit-tested; only the startup/shutdown wiring in `index.js` is missing. `index.js` already follows a subsystem pattern: optional subsystems are created in `initApp()` behind `config.<section>?.enabled` guards, stored in module-level variables, and stopped in `runShutdown()` (see the Slack listener and GC manager). The auth conventions are fixed by AGENTS.md §4.2: modes `jwt`, `apikey`, `none` (dev); apikey uses `AUTH_API_KEY` from env; JWT verification uses JWKS with audience/issuer enforcement. `jose` is already a dependency.

## Goals / Non-Goals

**Goals:**
- Make the `engine` config section effective: start the transport in `initApp()` when enabled, stop it in `runShutdown()`.
- Derive the `authenticate` callback from the existing auth modes without new secrets or new config keys.
- Keep the wiring unit-testable without booting the full engine.

**Non-Goals:**
- No changes to `src/engine/transport.js` behavior (routing, origins, limits stay as-is).
- No new auth modes, config keys, or env vars beyond the existing `AUTH_API_KEY` convention.
- No frontend work.

## Decisions

1. **Wire in `index.js` behind a small exported helper.** `initApp()` gains a block after `createEngine()`: when `config.engine?.enabled`, call `createEngineTransport({ engineConfig: config.engine, engine, authenticate })` and `await transport.start()`, storing the handle in a module-level `engineTransport` variable. The startup block is extracted into an exported helper (e.g., `startEngineTransport({ config, engine })`) so unit tests can exercise the enabled/disabled/failure paths without booting the engine. Alternative considered: testing `initApp()` directly — rejected because `initApp()` bootstraps the entire agent stack (orchestrator, checkpointer, skills), which unit tests must not do.

2. **Auth callback derived from env vars at connection time.** A new small module `src/engine/transportAuth.js` exports `createTransportAuthenticate()` returning an async `(headers) => boolean`:
   - If `AUTH_API_KEY` is set: accept when the request's `authorization` header equals `Bearer <AUTH_API_KEY>` (constant-time comparison via `node:crypto` `timingSafeEqual`).
   - Otherwise: accept (dev mode, `none`) — matching the transport's existing "accept-when-no-credentials-required" default and the `none` auth mode.
   - JWT mode: the project has no server-side JWT verification endpoint or JWKS config for inbound frontends today; adding one would introduce new config/secrets, which the issue forbids. The callback is structured so a JWT verifier can be added later without changing the transport. This is recorded as a deviation/limitation in the PR.
   Alternative considered: reading `config.api.credentials` profiles — rejected because those are outbound credential profiles for the `api` tool, not inbound auth.

3. **Graceful bind failure.** `transport.start()` rejects on server `error` (e.g., `EADDRINUSE`). The startup block wraps `start()` in try/catch, logs `logger.warn("[engine-transport] ...")`, and leaves `engineTransport = null` so shutdown is a no-op. The app continues running. Alternative considered: retry with backoff — rejected (YAGNI; the issue asks only for warn-and-continue).

4. **Startup logging.** On successful start, log the bound host/port via the structured logger: `logger.info(\`[engine-transport] listening on ${host}:${port}\`)`. No `console.log` (AGENTS.md §1.1).

5. **Shutdown ordering.** `runShutdown()` stops the transport before `engine.shutdown()` so no new commands can arrive while the engine tears down. Stop errors are caught and logged at debug level, mirroring the Slack listener pattern.

## Risks / Trade-offs

- [JWT auth mode not enforced at the transport] → Documented deviation; apikey mode is enforced when `AUTH_API_KEY` is set, and the origin allowlist (CSWSH defense) plus session limits still apply. A follow-up issue can add JWKS-based verification when a frontend auth endpoint exists.
- [Bind failure leaves the app running without the transport] → Intended per the issue; the warning is logged at startup so operators see it.
- [Testing `index.js` helpers] → The helper is exported for tests only, consistent with the existing `export { getCopilotAuthPrompt }` pattern at the bottom of `index.js`.

## Migration Plan

No migration: the `engine` section defaults to `enabled: false`, so behavior is unchanged unless an operator opts in via `ENGINE_ENABLED=true`. Rollback is reverting the commit.

## Open Questions

None.