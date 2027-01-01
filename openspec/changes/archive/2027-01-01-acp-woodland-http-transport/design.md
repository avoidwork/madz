# Design

## Context

See proposal.md — Why. The ACP server (`src/acp/server.js`) currently couples its JSON-RPC dispatch (`processLine`: validate → rate-limit → initialize-gate → dispatch → timeout) to readline over injectable `input`/`output` streams. woodland v22.4.2+ is already a dependency; `src/web/sshServer.js` is the reference woodland binding pattern (`woodland({...})` app, `createServer(app.route)`). `src/agentProtocol/auth.js` provides `createAuthMiddleware` (timing-safe Bearer API keys, HS256 JWT via `jose`). woodland does not auto-parse request bodies (`req.body` stays empty) but enforces `bodyLimit` via its built-in `always` middleware (destroys the request and returns 413). woodland supports SSE by writing `text/event-stream` frames through the response object.

## Goals / Non-Goals

**Goals:**
- One JSON-RPC core, two bindings (stdio default, woodland HTTP), zero behavior change for stdio.
- HTTP security posture inherited entirely from woodland (body limit, CORS/origins, Host validation, nosniff).
- Auth reuse, not new auth.

**Non-Goals:**
- No TLS in madz, no websockets for ACP, no changes to `src/acp/protocol.js` semantics or the webRelay.

## Decisions

1. **Transport interface shape.** Extract the request pipeline into `createAcpHandler(options)` returning `{ handleMessage(rawMessage), notify(method, params), isInitialized() }` where `handleMessage` returns a response object or `null` (notifications, suppressed responses). The stdio transport wraps it with readline + line framing; the HTTP transport wraps it per-request. Alternative considered: a class-based transport registry — rejected as over-abstraction (YAGNI); two bindings do not justify a plugin system.

2. **woodland app construction.** `woodland({ origins: acp.allowedOrigins ?? [], bodyLimit })` with `bodyLimit` defaulting to 1 MB (mirrors `DEFAULT_MAX_BODY_SIZE` in `src/agentProtocol/server.js`). The route is registered as `app.post("/acp", authMiddleware, handler)`. Alternative considered: mounting on the consolidated webRelay server — rejected; the issue specifies a dedicated ACP server process (`--message acp` mode) with its own port.

3. **Body reading.** woodland does not parse bodies, so the route handler reads the stream itself (same `req.on("data"/"end")` pattern as `src/agentProtocol/server.js` `parseBody`), but the size cap is enforced by woodland's `bodyLimit` middleware — the handler does not hand-roll a second limit. Malformed JSON → HTTP 400 with a JSON-RPC PARSE_ERROR body.

4. **SSE streaming.** For `acp/session/message` requests, the handler responds with `Content-Type: text/event-stream` and writes each notification as an SSE frame (`event: acp/notification`, `data: <json>`), then writes the final JSON-RPC response as a terminal `event: acp/response` frame and ends the stream. Non-message methods use plain `res.json`. Alternative considered: a separate SSE subscription endpoint — rejected; one request/one response keeps woodland's request model intact and avoids connection-state management. SSE drop: the handler listens for `res.on("close")` and stops writing (writes after destroy are no-ops guarded by `res.writableEnded`/`destroyed` checks).

5. **Auth wiring.** `createAuthMiddleware(acp.auth)` from `src/agentProtocol/auth.js` is invoked as woodland route middleware on `/acp`. On failure → HTTP 401. When unconfigured, log a startup warning (mirrors agentProtocol). stdio path never touches auth.

6. **Config keys.** `acp.transport` (`z.enum(["stdio","http"]).default("stdio")`), `acp.port` (`z.number().int().min(1).max(65535).default(3900)`), `acp.host` (`z.string().default("127.0.0.1")` — production-safe loopback default), `acp.allowedOrigins` (`z.array(z.string()).default([])`), `acp.auth` (object with `apiKey`, `apiKeys`, `jwtSecret`, all optional strings, env-interpolated by the existing loader).

7. **Startup branch.** In `runAcp()`: `if (acpConfig.transport === "http")` → build the woodland transport, `server.listen(acp.port, acp.host)`, log the bound address; keep the process alive until shutdown. The stdio path is untouched.

## Risks / Trade-offs

- [woodland bodyLimit destroys oversized requests rather than responding cleanly] → Acceptable: woodland's documented behavior; the 413 is still delivered when the response can be written before destroy.
- [SSE keeps the HTTP connection open for the request duration] → Bounded by `requestTimeoutMs`; the timeout path ends the stream with a TIMEOUT error frame.
- [Single shared `initialized` flag across HTTP connections] → Matches stdio semantics (one server, one lifecycle); documented as a known limitation.
- [Port conflicts at startup] → `server.on("error")` logs and exits non-zero; no silent fallback.

## Migration Plan

No migration: defaults preserve current behavior. Rollback = revert the branch; no data or config state changes.