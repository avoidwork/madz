# Design

## Context

See proposal.md — Why. Three web surfaces exist today:

- `src/web/sshServer.js` — `createSshWebServer({ config, pty })` builds a `woodland({ autoIndex: true })` app, wraps its request handler to intercept sandbox API routes (`createSandboxApi`), serves the static terminal frontend from `web/`, and handles `/ws` (PTY terminal) and `/ws/sandbox` (file events) WebSocket upgrades with origin validation. Started standalone via `src/web/relay.js` on `config.webRelay.port`. Deliberately disconnected from the agent engine.
- `src/web/aguiServer.js` — `createAguiServer({ config, dispatchProvider, resumeProvider, getState })`, raw `node:http` `createServer`, manual routing for `POST /agui`, `POST /agui/stream`, `GET /agui/health`, CORS preflight. Needs agent-engine dependencies.
- `src/agentProtocol/server.js` — `createAgentProtocolServer({ config, dispatchProvider, threadStore, runManager })`, raw `node:http` `createServer`, manual routing for `/ok`, `/runs/wait`, `/runs/stream`, `/runs/:id/status`, `/threads*`, `/store/items*`, `/assistants`, with auth middleware, role checks, thread ownership, namespace scoping, body caps. Needs agent-engine dependencies.

Constraints: zero new dependencies; woodland is already a dependency; the framework-free modules (`aguiMapper.js`, `langGraphStream.js`, `auth.js`, `permissions.js`, `threads.js`, `protocol.js`) must stay unchanged; all existing test coverage must be preserved; Agent Protocol credentials stay env-var driven.

## Goals / Non-Goals

**Goals:**

- One `node:http` server, one port, one lifecycle serving terminal + sandbox + AG-UI + Agent Protocol routes.
- Exact preservation of SSE contracts, auth semantics, ownership checks, origin checks, path validation, and rate limits.
- Config collapse into the `webRelay` section with route-level toggles.
- Test migration with no coverage loss, plus a one-port integration test.

**Non-Goals:**

- No rewrite of woodland route registration; no changes to the framework-free modules; no frontend changes under `web/`; no changes to the ACP stdio server.

## Decisions

### D1: Handler factories, not woodland route registration

`createAguiServer` is refactored into `createAguiHandler({ config, dispatchProvider, resumeProvider, getState })` returning an async `(req, res)` handler; `createAgentProtocolServer` into `createAgentProtocolHandler({ config, dispatchProvider, threadStore, runManager })` likewise. The internal routing logic (pathname matching, SSE framing, auth chain) moves verbatim — only the `createServer` wrapper and `close()` are removed.

*Rationale:* woodland's router is used for static files; the folded handlers keep their proven manual routing inside the same request chain, minimizing rewrite risk and preserving exact SSE/auth semantics. *Alternative:* registering each endpoint as a woodland route — rejected; woodland's router does not model long-lived SSE responses or the auth chain cleanly, and it would force rewriting tested logic.

Backward-compatible exports: the old `createAguiServer` / `createAgentProtocolServer` names are removed (the issue mandates folding); tests migrate to the handler factories.

### D2: Mount order in the consolidated request handler

`createSshWebServer` gains optional options: `agui` (route config), `agentProtocol` (route config), `dispatchProvider`, `resumeProvider`, `getState`, `threadStore`, `runManager`. The request chain becomes:

1. Sandbox API intercept (unchanged, first).
2. AG-UI handler — only when `agui` options with `enabled: true` and `dispatchProvider` are present.
3. Agent Protocol handler — only when `agentProtocol` options with `enabled: true` and `dispatchProvider` are present.
4. Woodland static/routes (unchanged, last).

*Rationale:* sandbox routes keep priority (existing behavior); folded families are additive and cannot shadow woodland static routes because they match only their own prefixes (`/agui`, `/agui/stream`, `/agui/health`, `/ok`, `/runs`, `/threads`, `/store`, `/assistants`). *Alternative:* mounting folded routes inside woodland — rejected per D1.

### D3: Consolidated server runs in the agent process; relay.js stays a thin launcher

`index.js` starts the consolidated server after bootstrap when `config.webRelay.enabled`, passing the agent-engine dependencies. `--mode agui` and `--mode serve` both route to this consolidated startup (the two separate `runAguiServer` / `runAgentProtocolServer` functions are deleted). `src/web/relay.js` remains as a thin launcher that starts `createSshWebServer({ config })` with no agent options — terminal + sandbox only.

*Rationale:* the sandbox UI needs only config + sandbox paths, so the standalone relay keeps working for terminal-only deployments; the agent routes require the orchestrator, which only exists in the agent process. *Alternative:* deleting relay.js — rejected; it would break the standalone sandbox UI use case the issue explicitly protects.

### D4: Config nesting under webRelay

`WebRelaySchema` gains:

```js
agui: z.object({
  enabled: z.boolean().default(false),
  allowedOrigins: z.array(z.string()).default(["http://localhost:3000"]),
  maxConnections: z.number().int().min(1).max(100).default(10),
  streamEnabled: z.boolean().default(true),
}).default({}),
agentProtocol: z.object({
  enabled: z.boolean().default(false),
  allowedOrigins: z.array(z.string()).default(["http://localhost:3000"]),
  maxBodySize: z.number().int().positive().default(1048576),
  maxConcurrentRuns: z.number().int().positive().default(10),
}).default({}),
```

`src/config/schemas/agui.js` is deleted; `config.js` drops the `agui` import/registration; `config.yaml` replaces the top-level `agui:` and `agentProtocol:` blocks with the nested keys under `webRelay:`. Host/port are not duplicated — the one server uses `webRelay.host`/`webRelay.port`. The env-var reverse map picks up `WEB_RELAY_AGUI_*` / `WEB_RELAY_AGENT_PROTOCOL_*` automatically (schema-driven); `MADZ_AGENT_PROTOCOL_*` credential env vars are untouched (they are read directly by `auth.js`, not via the config map). `DROPPED_KEYS` needs no change.

*Rationale:* nested sub-sections keep one config surface and one enable-flag path while preserving per-family toggles. *Alternative:* a new top-level `web` section — rejected; renaming `webRelay` would churn the env-var surface (`WEB_RELAY_ENABLED`) for no behavioral gain.

### D5: madz-web → docs/REFERENCE_USESTREAM.md

The `madz-web/` directory is deleted. `docs/REFERENCE_USESTREAM.md` carries the `MadzStreamPanel.jsx` component reference (in a fenced code block) plus the README's integration guide and security guidance (setup, hook usage, subagent discovery, custom state projections, CORS/no-credentials/XSS). `docs/WEB_STREAMING.md` links to it.

*Rationale:* the issue offers both an appendix and a standalone doc; a standalone `REFERENCE_USESTREAM.md` keeps WEB_STREAMING.md focused on the server-side contract.

### D6: Test migration strategy

- `tests/unit/web/aguiServer.test.js` → exercises `createAguiHandler` wrapped in a minimal `node:http` test server (same assertions: SSE ordering, CORS, 429, 400, stream toggle, health).
- `tests/unit/agentProtocol/server.test.js` and `integration.test.js` → exercise `createAgentProtocolHandler` the same way (auth, ownership, roles, body caps, SSE).
- `tests/unit/run/status-endpoint.test.js` → re-targets the handler.
- `aguiMapper.test.js`, `langGraphStream.test.js`, `auth.test.js`, `threads.test.js`, `permissions.test.js`, `protocol.test.js` → unchanged (framework-free modules).
- New `tests/integration/web-surface-consolidation.test.js` → starts ONE `createSshWebServer` with agent options and a pty mock, hits `/agui/health`, `POST /agui` (SSE), `GET /ok`, `POST /runs/wait`, and a sandbox API route on the same port.

## Risks / Trade-offs

- [Route shadowing] Folded prefixes could shadow woodland static routes → Mitigation: folded handlers match only their own exact prefixes and are mounted before woodland but after sandbox; integration test asserts static frontend and sandbox routes still respond.
- [SSE through the wrapper] Long-lived SSE responses must not be buffered or closed by the chain → Mitigation: handlers write directly to `res` exactly as before; the wrapper only delegates; integration test reads a full SSE stream.
- [Breaking config change] Existing `config.yaml` files with top-level `agui:`/`agentProtocol:` sections become inert → Mitigation: documented migration note in CONFIGURATION.md and the PR; zod strips unknown top-level keys (no validation failure).
- [Standalone relay divergence] relay.js serves fewer routes than the agent-process server → Mitigation: documented; the sandbox UI (its purpose) is unaffected.
- [Coverage loss during migration] → Mitigation: assertion-by-assertion port of existing tests; `npm run coverage` compared before/after for the touched files.

## Migration Plan

1. Land the consolidated server + handler refactor + config collapse + tests in one PR (this change).
2. Operators move `agui:` / `agentProtocol:` config.yaml blocks under `webRelay:`; ports 3001/8123 are no longer used.
3. Rollback: revert the PR; the previous standalone servers resume on their old ports.