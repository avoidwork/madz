# Design

## Context

See proposal.md — Why. The Agent Protocol server (`src/agentProtocol/`) ships with boolean auth (`createAuthMiddleware` → `{ok}`), an ownerless thread registry, a global store, and no authorization layer. Constraints: zero new runtime dependencies, secrets only via environment variables (AGENTS.md §1.2), KISS/YAGNI (§1.4), and single-user dev behavior must not regress.

## Goals / Non-Goals

**Goals:**
- Identity-resolving auth middleware that composes with the existing server routing.
- Ownership + RBAC + namespace scoping enforced in the server layer, not the client.
- A pure, testable permission-override resolver.

**Non-Goals:**
- Durable user store, OAuth, JWKS remote verification.
- Sandbox tool-layer consumption of permission profiles.
- Auth rate limiting (existing connection caps remain).

## Decisions

1. **Identity as middleware return value.** `authenticate()` returns `{ ok, userId, role }` instead of `{ ok }`. The server threads the identity through handlers as a parameter. Alternative — an `AsyncLocalStorage` request context — was rejected: the server is a single request handler chain; explicit parameters are simpler and testable (KISS).

2. **API-key format `userId:secret[;userId:secret...]` in `MADZ_AGENT_PROTOCOL_API_KEYS`, with optional `userId:secret:role`.** Secrets stay in env (AGENTS.md §1.2); each candidate secret is compared with the existing timing-safe `safeEqual`, and iteration does not short-circuit on match position (all entries are compared to keep timing uniform). Alternative — one key per env var — does not scale to multi-user. The legacy `MADZ_AGENT_PROTOCOL_API_KEY` remains supported for single-user deployments: a lone key resolves to `{ userId: "default", role: "admin" }` so existing deployments keep full access.

3. **JWT identity from `sub` (fallback `user_id`), role from `role` (default `member`, validated against the enum).** HS256 stays pinned; `jose` already rejects expired tokens. Tokens without an identity are rejected — an authenticated-but-anonymous principal would defeat isolation.

4. **404, never 403, for foreign threads.** A 403 confirms existence (IDOR oracle). Ownership is checked before role denial so a viewer probing another user's thread also gets 404.

5. **Runs on foreign thread ids create a fresh thread.** `resolveThread` filters by owner; a miss creates a new thread owned by the caller. Alternative — 404 on the run — breaks LangGraph Platform clients that auto-create threads.

6. **Store scoping in the server, not the store.** The server prefixes `["users", userId, ...namespace]`; `createStore` stays generic. The NUL-joined namespace key already prevents segment-injection collisions.

7. **RBAC as a static hierarchy map** (`{ viewer: 0, member: 1, admin: 2 }`) with a `requireRole(identity, minRole)` check per route class. Alternative — policy engine — is YAGNI.

8. **`permissions.js` as a pure module.** `resolveUserPermissions(defaults, perUser, userId)` shallow-merges via `Object.keys` filtering of `__proto__`/`constructor`/`prototype`. Wiring into sandbox execution is deferred (YAGNI); the resolver is the spec'd integration point.

## Risks / Trade-offs

- [Env-var key list is process-lifetime] → Rotation requires restart; acceptable for the initial implementation, documented in config.yaml.
- [Timing uniformity across key entries] → Compare all entries before deciding; O(n) per request, n is small.
- [404-on-foreign-thread hides bugs for legitimate clients] → Logged at debug level server-side without echoing the thread id.
- [Shallow merge only] → Nested override profiles replace rather than deep-merge; documented, deliberate (KISS).

## Migration Plan

Additive and backward compatible: unconfigured-auth mode and the legacy single `MADZ_AGENT_PROTOCOL_API_KEY` preserve current behavior. Rollback = revert the branch; no data migration.