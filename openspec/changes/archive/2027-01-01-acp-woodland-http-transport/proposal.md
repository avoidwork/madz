# Proposal

## Why

The ACP server (`src/acp/server.js`) is stdio-only: newline-delimited JSON-RPC 2.0 over stdin/stdout, which assumes the IDE spawns madz as a local child process. madz commonly runs in a Docker container, where an IDE on the host has no stdio path to madz — workarounds like `docker exec -i` are fragile. A network transport makes ACP usable from containers and remote development setups (Issue #2923).

## What Changes

- Refactor `src/acp/server.js` so the JSON-RPC request handler is decoupled from the stdio streams behind a transport interface; stdio remains the default, fully backward-compatible transport.
- Add a woodland-based HTTP transport (`src/acp/httpTransport.js`): `POST /acp` JSON-RPC endpoint on a `woodland()` app, following the `src/web/sshServer.js` reference pattern. Raw node:http is NOT acceptable — woodland is the single source of HTTP security posture (body-size limits, CORS/origin validation, Host handling).
- Stream agent notifications (progress, tool calls) to HTTP clients via woodland SSE/chunked responses.
- Extend `src/config/schemas/acp.js` with `acp.transport` (`stdio` | `http`, default `stdio`), `acp.port`, `acp.host` (default loopback), `acp.allowedOrigins`, and http auth settings.
- Wire Bearer API key / HS256 JWT auth (reusing `src/agentProtocol/auth.js`) through woodland middleware; stdio needs no auth, http does.
- Add a startup branch in `index.js` `runAcp()`: when `acp.transport === "http"`, start the woodland server and log the bound address.
- Update `docs/FEATURES.md`, `docs/CONFIGURATION.md`, `docs/OVERVIEW.md` for both transports and the container use case.

## Capabilities

### New Capabilities

- `acp-transport`: Transport-agnostic ACP JSON-RPC handling with two bindings — stdio (default, line-delimited) and woodland HTTP (`POST /acp` with SSE streaming, auth, origin validation, body-size limits) — plus the `acp.transport`/`acp.port`/`acp.host` configuration that selects between them.

### Modified Capabilities

(none — no existing spec covers ACP; `agent-protocol-auth` requirements are unchanged, the ACP transport only reuses its auth module.)

## Impact

- **Code:** `src/acp/server.js` (refactor), `src/acp/httpTransport.js` (new), `src/config/schemas/acp.js`, `index.js` (`runAcp`).
- **Tests:** `tests/unit/acp.test.js` (must pass unmodified), `tests/unit/acp-config.test.js` (extend), `tests/unit/acp-transport.test.js` (new), `tests/integration/acpHttpTransport.test.js` (new).
- **Docs:** `docs/FEATURES.md`, `docs/CONFIGURATION.md`, `docs/OVERVIEW.md`.
- **Dependencies:** none new — woodland v22.4.2+ and `jose` are already dependencies.
- **Security:** the http transport widens the attack surface; auth required when configured, loopback default bind, woodland security applies. Exposing beyond loopback requires TLS termination at a reverse proxy (documented).

## Non-goals

- No new HTTP dependencies or hand-rolled HTTP server.
- No changes to the ACP method set or `src/acp/protocol.js` semantics.
- No TLS implementation in madz (reverse-proxy termination is the documented path).
- No changes to the webRelay, AG-UI, or Agent Protocol surfaces.
- No websocket transport for ACP.