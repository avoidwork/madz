# Tasks

## 1. Transport Abstraction (src/acp/server.js)

- [ ] 1.1 Extract the JSON-RPC request pipeline (validate → rate-limit → initialize-gate → dispatch → timeout) from `processLine` into a transport-agnostic `createAcpHandler(options)` exported from `src/acp/server.js`, with JSDoc; rewire the stdio transport on top of it so existing behavior is byte-identical. Verify: `node --test tests/unit/acp.test.js` passes unmodified.
- [ ] 1.2 Add unit tests for the transport abstraction (handler dispatch, rate limit, initialize gate, timeout, notification suppression) in `tests/unit/acp-transport.test.js`. Verify: `node --test tests/unit/acp-transport.test.js` passes.

## 2. Config Schema (src/config/schemas/acp.js)

- [ ] 2.1 Add `transport` (enum stdio|http, default stdio), `port` (int 1–65535, default 3900), `host` (default `127.0.0.1`), `allowedOrigins` (array, default []), and `auth` (apiKey/apiKeys/jwtSecret optional strings) to `AcpSchema` with JSDoc. Verify: `node --test tests/unit/acp-config.test.js` passes.
- [ ] 2.2 Extend `tests/unit/acp-config.test.js` with cases for the new keys: defaults, enum rejection, port range bounds, host default, allowedOrigins, auth sub-object. Verify: the extended test file passes.

## 3. woodland HTTP Transport (src/acp/httpTransport.js)

- [ ] 3.1 Create `src/acp/httpTransport.js`: `createAcpHttpTransport(options)` building `woodland({ origins, bodyLimit })`, registering `POST /acp` with auth middleware (reusing `createAuthMiddleware` from `src/agentProtocol/auth.js`) and the JSON-RPC handler; 400 on malformed JSON-RPC, 401 on auth failure; SSE streaming (`text/event-stream`) for `acp/session/message` with notification frames, terminal response frame, and safe handling of client disconnects. JSDoc on all public functions. Verify: module imports cleanly and `node --test tests/unit/acp-transport.test.js` still passes.
- [ ] 3.2 Integration test `tests/integration/acpHttpTransport.test.js`: start the woodland transport on an ephemeral port; POST `acp/initialize` then `acp/session/message` with a mocked dispatch that emits chunks; verify JSON-RPC responses and SSE notification frames; edge cases — malformed JSON (400), missing/invalid Bearer token (401), concurrent requests over the limit (RATE_LIMITED), request timeout (TIMEOUT), SSE client drop mid-stream (no crash). Verify: `node --test tests/integration/acpHttpTransport.test.js` passes.

## 4. Startup Wiring (index.js)

- [ ] 4.1 In `runAcp()`, branch on `acp.transport === "http"`: start the woodland HTTP transport on `acp.host:acp.port`, log the bound address via the structured logger, handle listen errors (log + non-zero exit), keep the process alive until shutdown; stdio path unchanged. Verify: app starts with `acp.transport: http` config (manual smoke via `timeout` run) and stdio mode still starts.

## 5. Documentation

- [ ] 5.1 Update `docs/FEATURES.md`, `docs/CONFIGURATION.md`, `docs/OVERVIEW.md`: describe both transports, the new config keys (`acp.transport`, `acp.port`, `acp.host`, `acp.allowedOrigins`, `acp.auth`), the container use case, the auth requirement for http, and TLS termination at a reverse proxy for non-loopback exposure. Verify: docs grep for the new keys and both transport names.

## Workflow follow-up

- Run `npx oxfmt` on all new/changed files before committing (CI enforces formatting).
- Run `npm run lint` and the scoped test files; archive the change with spec sync after implementation audit.