# Design

## Context

See proposal.md — Why. madz already ships two dependency-free HTTP/stdio servers: `src/web/aguiServer.js` (node:http + SSE + CORS + connection cap) and `src/acp/server.js` (JSON-RPC over stdio). Thread persistence exists in `src/session/checkpointer.js` (`createCheckpointer`, sqlite/memory modes). The orchestrator dispatch contract used by both servers is `dispatchProvider(message, provider, streamingCallback, signal)` with chunk callbacks. `zod` and `jose` are existing dependencies. The `serve` mode slots into the existing `--mode` dispatch in `index.js` (`chat` | `interactive` | `agui` | `acp`).

## Goals / Non-Goals

**Goals:**
- A single `src/agentProtocol/` module with four focused files (protocol schemas, auth, threads/store, server) plus an `index.js` barrel.
- Zero new runtime dependencies.
- Testable in isolation: the server factory takes injected `dispatchProvider` and `threadStore`, so tests run with a stub orchestrator and no LLM providers.

**Non-Goals:**
- LangGraph Platform parity beyond `/runs`, `/threads`, `/store`, `/assistants`.
- Durable store backends, resumable streams, WebSocket transport, OAuth.

## Decisions

1. **node:http over fastify/hono.** The issue permits either, but the project's "no heavy frameworks" constraint and the two existing hand-rolled servers make node:http the consistent choice. Alternative rejected: fastify adds a dependency and a plugin model for one endpoint family.
2. **Zod schemas in `protocol.js`, validated at the routing boundary.** Mirrors `src/acp/protocol.js`. Every body schema (run, thread patch, state update, store item/search) is exported so unit tests can assert validation directly. Alternative rejected: hand-rolled checks (inconsistent with project convention).
3. **Auth via env vars, not config.yaml.** `MADZ_AGENT_PROTOCOL_API_KEY` and `MADZ_AGENT_PROTOCOL_JWT_SECRET` keep secrets out of the YAML config file (which is committed). API key comparison uses `crypto.timingSafeEqual` on equal-length buffers. JWT uses `jose.jwtVerify` with HS256. Alternative rejected: config-file tokens (leak risk).
4. **Thread registry is a Map of protocol thread id → `{ thread_id, metadata, created_at }`; state goes through the checkpointer.** The registry owns lifecycle (create/delete/patch); the checkpointer owns durable state, keyed by `thread_id` in LangGraph config. When no checkpointer is configured, state endpoints return 503 with a clear message. Alternative rejected: bypassing the checkpointer with a parallel store (dual source of truth).
5. **SSE event mapping is inline in `server.js`, not a separate mapper.** The Agent Protocol event set (`metadata`, `values`, `messages/partial`, `end`, `error`) is small; `aguiMapper.js` exists because AG-UI has a large typed event taxonomy. Chunks from `dispatchProvider` map: text chunks → `messages/partial`, final result → `values` + `end`, thrown error → `error`.
6. **`serve` mode reuses the `agui` bootstrap path.** `runAgentProtocolServer()` in `index.js` follows `runAguiServer()`: same bootstrap, `config.agentProtocol` section (`enabled`, `host` default `127.0.0.1`, `port` default `8123`, `maxBodySize`, `allowedOrigins`, `maxConcurrentRuns`), SIGINT/SIGTERM via `runShutdown`. `parseArgs` mode description updated to include `serve`.
7. **Body size cap enforced during streaming read.** The body parser accumulates chunks and destroys the request with 413 as soon as the cap is exceeded, rather than buffering the full payload first.

## Risks / Trade-offs

- [In-memory thread registry loses thread metadata on restart] → Thread *state* survives via the checkpointer; registry rebuild is out of scope and documented. Mitigation: state endpoints tolerate unknown registry entries by falling back to the checkpointer when a `thread_id` is supplied.
- [Concurrent runs on the same thread interleave checkpoint writes] → LangGraph checkpointer serializes per `thread_id`; the server additionally rejects a second concurrent run on a thread with 409.
- [SSE client disconnect leaks the connection counter] → `res.on("close")` decrements the counter in a `finally`-equivalent path.
- [No auth configured in production] → Startup warning + loopback default bind; documented in the config section.
- [Large payloads exhaust memory] → 1 MB default cap enforced during read (Decision 7).

## Migration Plan

Additive change: no existing behavior changes. Rollback = revert the branch; the `serve` mode is opt-in and `agentProtocol.enabled` defaults to false in shipped config.