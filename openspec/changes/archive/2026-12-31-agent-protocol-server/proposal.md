# Proposal

## Why

The async subagent infrastructure (`src/agent/deepAgents.js`) references `graphId` and `url` for remote subagents, but madz ships no server to serve them. Without an Agent Protocol server, madz cannot host async subagents that run independently, expose its orchestrator to remote clients (web frontends, other agents), or participate in multi-agent delegation architectures. The managed LangSmith Agent Server was rejected because madz is self-hosted by design; MCP-only exposure was rejected because MCP is for tool consumption, not full agent sessions. (Issue #2874)

## What Changes

- Add a self-hosted Agent Protocol (LangGraph Platform-compatible) HTTP server in a new `src/agentProtocol/` module, built on `node:http` with zero new runtime dependencies, mirroring the `src/web/aguiServer.js` pattern.
- Expose the standard endpoint families: `POST /runs/wait`, `POST /runs/stream` (SSE), thread CRUD (`/threads`, `/threads/{id}`, `/threads/{id}/state`), key-value store (`/store/items`, `/store/items/search`), `GET /assistants`, and `GET /ok`.
- Wire thread persistence through the existing checkpointer (`src/session/checkpointer.js`).
- Add Bearer-token authentication middleware (static API key or HS256 JWT via the existing `jose` dependency), configured through environment variables.
- Add request hardening: Zod body validation, content-type enforcement, request size limits, CORS allowlist, concurrent-run cap.
- Add a `serve` CLI mode (`madz --mode serve`) that boots the full agent stack and starts the server.

## Capabilities

### New Capabilities

- `agent-protocol-server`: The Agent Protocol HTTP server itself — endpoint routing, request validation, SSE streaming, CORS, rate limiting, and the `serve` CLI mode.
- `agent-protocol-auth`: Bearer-token authentication middleware (API key or JWT) and its security requirements for the Agent Protocol server.
- `agent-protocol-threads`: Thread registry and state persistence for Agent Protocol threads, backed by the existing LangGraph checkpointer, plus the key-value store endpoints.

### Modified Capabilities

<!-- None. The async-subagents spec's `graphId`/`url` references are unchanged; this change provides the server behind them. -->

## Impact

- **New code:** `src/agentProtocol/protocol.js`, `src/agentProtocol/auth.js`, `src/agentProtocol/threads.js`, `src/agentProtocol/server.js`, `src/agentProtocol/index.js`.
- **Modified code:** `index.js` (new `serve` mode in `parseArgs` and `main()` dispatch, `runAgentProtocolServer()`), `config.yaml` documentation for the new `agentProtocol` config section.
- **Dependencies:** none added — `zod`, `jose`, and `node:http` are already present.
- **Tests:** new `tests/unit/agentProtocol/` suite following `tests/unit/web/aguiServer.test.js` conventions.
- **Security:** server binds loopback by default; credentials come only from environment variables and are never echoed in responses or logs.

## Non-goals

- ASGI/Python hosting or LangGraph Platform parity beyond the four endpoint families.
- Durable `/store` backends (in-memory Map only; interface shaped for a future sqlite store).
- OAuth flows, per-user RBAC, multi-tenancy, daemonization, WebSocket transport.
- Adding `@langchain/langgraph-sdk` (client SDK) or a web framework (fastify/hono) — the wire format is implemented directly with Zod.