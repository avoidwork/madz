# Tasks

## 1. Identity-Resolving Auth Middleware

- [ ] 1.1 Extend `src/agentProtocol/auth.js`: parse `MADZ_AGENT_PROTOCOL_API_KEYS` (`userId:secret[:role]`, `;`-separated, timing-safe compare across all entries), resolve JWT identity from `sub`/`user_id` with validated `role` claim (default `member`), reject identity-less tokens, keep legacy `MADZ_AGENT_PROTOCOL_API_KEY` as `{ userId: "default", role: "admin" }`, and return `{ ok, userId, role }` from `authenticate()` with unconfigured passthrough yielding `{ userId: null, role: "admin" }`; verify with `tests/unit/agentProtocol/auth.test.js` covering multi-key identity, unknown key, JWT identity, expired JWT, missing sub, unknown role, legacy key, and passthrough
- [ ] 1.2 Export the new auth surface (roles constant, key parsing) through `src/agentProtocol/index.js` if needed by the server; verify `node -e "import('./src/agentProtocol/index.js')"` resolves

## 2. Thread Ownership

- [ ] 2.1 Extend `createThreadRegistry` in `src/agentProtocol/threads.js` so `create(metadata, owner)` stores an `owner` field on the thread and `get`/`list` expose it; verify with `tests/unit/agentProtocol/threads.test.js` covering owner storage and ownerless threads
- [ ] 2.2 Enforce ownership in `src/agentProtocol/server.js`: pass the authenticated `userId` as owner on thread creation, return 404 for non-owner access on all `/threads/{id}` routes (checked before role denial), and make `resolveThread` create a fresh thread when a run references a foreign thread id; verify with `tests/unit/agentProtocol/server.test.js` covering foreign-thread 404s and run isolation

## 3. Store Namespace Scoping

- [ ] 3.1 Scope `/store/items` writes and searches in `src/agentProtocol/server.js` under `["users", userId, ...namespace]` (unscoped passthrough when `userId` is null); verify with `tests/unit/agentProtocol/server.test.js` covering two-user non-collision and search isolation

## 4. Workspace RBAC

- [ ] 4.1 Add a role-hierarchy check (`viewer < member < admin`) in `src/agentProtocol/server.js` gating mutating endpoints with generic 403 responses (viewer: no mutations; member: no thread delete or state write; admin: all); verify with `tests/unit/agentProtocol/server.test.js` covering viewer 403, member 403 on delete, admin 200

## 5. Per-User Permission Overrides

- [ ] 5.1 Create `src/agentProtocol/permissions.js` exporting `resolveUserPermissions(defaults, perUser, userId)` — shallow merge of the user's override over defaults, prototype-pollution keys ignored, defaults returned for unknown users; export from the barrel; verify with `tests/unit/agentProtocol/permissions.test.js` covering override-wins, gap-fill, unknown user, and `__proto__`/`constructor` rejection

## 6. Integration and Documentation

- [ ] 6.1 Extend `tests/unit/agentProtocol/integration.test.js`: two users with distinct API keys create threads, each reads/patches/deletes only their own, store writes do not collide, and a viewer is denied mutations; verify `node --test tests/unit/agentProtocol/` passes
- [ ] 6.2 Document `MADZ_AGENT_PROTOCOL_API_KEYS` and the JWT `role` claim in the `agentProtocol` section comments of `config.yaml`; verify the file still loads via `node -e "import('./src/config/loader.js').then(m => m.loadConfig())"`