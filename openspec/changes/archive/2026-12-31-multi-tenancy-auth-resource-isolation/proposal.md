# Proposal

## Why

madz's Agent Protocol server authenticates with a single shared API key or a bare JWT and treats every authenticated request as the same anonymous principal: threads have no owner, store namespaces are global, and there is no authorization beyond "authenticated or not". For team or enterprise deployment, multiple users need isolated sessions with their own threads, store data, and role-scoped permissions (issue #2880).

## What Changes

- Extend `src/agentProtocol/auth.js` so authentication resolves a user identity `{ userId, role }` instead of a boolean: API-key users declared via the new `MADZ_AGENT_PROTOCOL_API_KEYS` env var (`userId:secret` pairs, `;`-separated, timing-safe compare), JWT identity from the `sub`/`user_id` claim with role from the `role` claim (default `member`). Tokens that authenticate but yield no identity are rejected.
- Tag threads with an `owner` at creation and enforce ownership on all `/threads/{id}` routes and `/runs` thread resolution; foreign-thread access returns 404 (no existence disclosure) and runs on foreign thread ids create a fresh thread instead of hijacking.
- Scope `/store/items` namespaces server-side under `["users", userId, ...namespace]` so users cannot collide or read across scopes.
- Add workspace RBAC with an `admin > member > viewer` hierarchy enforced on mutating endpoints (403 on denial).
- Add `src/agentProtocol/permissions.js` with `resolveUserPermissions(defaults, perUser, userId)` — a pure per-user permission override resolver (prototype-pollution guarded) for sandbox permission profiles.
- Unconfigured-auth mode keeps current single-user behavior (passthrough, `userId: null`, `role: "admin"`).

## Capabilities

### New Capabilities

- `multi-tenancy-isolation`: Per-user resource isolation for the Agent Protocol server — thread ownership tags with IDOR enforcement, per-user store namespace scoping, and per-user permission override resolution.

### Modified Capabilities

- `agent-protocol-auth`: Authentication now resolves a user identity (`userId`, `role`) rather than a boolean; adds multi-user API keys via `MADZ_AGENT_PROTOCOL_API_KEYS`, JWT identity/role claims, identity-less token rejection, and the unconfigured-mode identity defaults.

## Impact

- **Modified code:** `src/agentProtocol/auth.js`, `src/agentProtocol/threads.js`, `src/agentProtocol/server.js`, `src/agentProtocol/index.js` (barrel), `config.yaml` (documentation comment), `tests/unit/agentProtocol/` (auth, threads, server, integration).
- **New code:** `src/agentProtocol/permissions.js`, `tests/unit/agentProtocol/permissions.test.js`.
- **Dependencies:** none new (`jose` already present).
- **APIs:** `/threads`, `/runs/*`, `/store/items*` behavior changes for multi-user deployments; single-user (unconfigured-auth) behavior is unchanged.

## Non-goals

- OAuth flows, JWKS remote verification, or a durable user/credential store.
- Cross-user thread sharing or ownership transfer.
- Wiring `resolveUserPermissions` into sandbox tool execution (the resolver is the integration point; tool-layer changes are a future change).
- Rate-limiting auth attempts (existing connection caps remain).