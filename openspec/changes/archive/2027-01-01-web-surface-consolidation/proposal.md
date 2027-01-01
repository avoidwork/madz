# Proposal

## Why

The overnight feature landings (#2863 AG-UI, #2874 Agent Protocol, #2875 useStream) each stood up their own web surface: two raw `node:http` servers (ports 3001 and 8123) plus a React example app at the repo root. madz already has one web service — the woodland-based webRelay (`src/web/sshServer.js`) that also serves the sandbox IDE UI. Three web surfaces where one is needed multiplies the operational footprint (ports, TLS, auth, lifecycle) and forks the frontend story away from woodland. One woodland-based server for all web concerns is the required end state. Closes #2914.

## What Changes

- **BREAKING** Fold the AG-UI server (`src/web/aguiServer.js`, port 3001) into the woodland-based web server as routes: `createAguiServer` becomes a request-handler factory (`createAguiHandler`) mounted by the consolidated server. `src/web/aguiMapper.js` and `src/web/langGraphStream.js` stay unchanged (framework-free).
- **BREAKING** Fold the Agent Protocol server (`src/agentProtocol/server.js`, port 8123) into the same server as routes: `createAgentProtocolServer` becomes a request-handler factory (`createAgentProtocolHandler`). `src/agentProtocol/auth.js`, `permissions.js`, `threads.js`, `protocol.js` stay unchanged.
- The consolidated server runs INSIDE the agent process (`index.js`): `createSshWebServer` gains optional agent-engine options (dispatchProvider, resumeProvider, getState, threadStore, runManager) and mounts the folded route handlers on the one port. The standalone `src/web/relay.js` entry point is reduced to a thin launcher for terminal+sandbox-only mode (keeps the sandbox UI working without the agent engine).
- **BREAKING** Collapse config: the top-level `agui` section (`src/config/schemas/agui.js`, deleted) and the untyped top-level `agentProtocol` block merge into nested `webRelay.agui` / `webRelay.agentProtocol` sub-sections in `src/config/schemas/webRelay.js`. The separate startup blocks in `index.js` (`runAguiServer`, `runAgentProtocolServer`) are removed; `--mode agui` and `--mode serve` start the consolidated server. Agent Protocol credentials remain env-var driven (`MADZ_AGENT_PROTOCOL_*`).
- Remove the `madz-web/` directory (documentation-grade example, not built or run by CI); move the useStream reference content into `docs/REFERENCE_USESTREAM.md`.
- Update `docs/CONFIGURATION.md`, `docs/WEB_STREAMING.md`, `docs/OVERVIEW.md`, `docs/FLOWS.md` (plus minimal touch-ups to DOCKER.md, FEATURES.md, THREAT_MODEL.md, DEVELOPMENT.md) for the single-server architecture.
- Migrate tests: `tests/unit/web/aguiServer.test.js`, `tests/unit/agentProtocol/server.test.js`, `tests/unit/agentProtocol/integration.test.js`, `tests/unit/run/status-endpoint.test.js` re-target the consolidated handlers; add an integration test hitting both `/agui` and Agent Protocol endpoints on one port. All existing coverage (auth, thread ownership, origin checks, path validation, rate limits, CORS, SSE contracts) is preserved.

## Capabilities

### New Capabilities

- `web-surface-consolidation`: The single woodland-based web server that mounts the SSH terminal relay, sandbox IDE, AG-UI routes, and Agent Protocol routes on one port with one lifecycle, one enable-flag path, and per-route-family toggles.

### Modified Capabilities

- `agui-event-streaming`: The AG-UI endpoint requirement changes from a standalone server on its own host/port to routes on the consolidated woodland server, gated by `webRelay.agui.enabled`.
- `langgraph-stream-endpoint`: The `/agui/stream` channel moves to the consolidated server; its configuration gate moves to `webRelay.agui.streamEnabled`.
- `agent-protocol-server`: The Agent Protocol routes mount on the consolidated server; the `serve` CLI mode starts the consolidated server instead of a standalone listener on port 8123.
- `web-ssh-terminal`: The web server requirement extends to mounting the AG-UI and Agent Protocol route families when enabled.
- `web-frontend-example`: The `madz-web/` example app requirement is removed; the useStream reference content lives in `docs/REFERENCE_USESTREAM.md`.

## Impact

- **Code:** `src/web/sshServer.js`, `src/web/aguiServer.js`, `src/web/relay.js`, `src/agentProtocol/server.js`, `index.js`, `src/config/schemas/webRelay.js`, `src/config/schemas/agui.js` (deleted), `src/config/config.js`, `config.yaml`.
- **Removed:** `madz-web/` directory.
- **Docs:** `docs/CONFIGURATION.md`, `docs/WEB_STREAMING.md`, `docs/OVERVIEW.md`, `docs/FLOWS.md`, `docs/REFERENCE_USESTREAM.md` (new), plus touch-ups.
- **Tests:** `tests/unit/web/aguiServer.test.js`, `tests/unit/agentProtocol/server.test.js`, `tests/unit/agentProtocol/integration.test.js`, `tests/unit/run/status-endpoint.test.js`, new consolidated-server integration test.
- **Dependencies:** none new. woodland is already a dependency.
- **Security:** Agent Protocol API keys/JWT secret remain env-var driven with timing-safe compare; per-user thread ownership; woodland's built-in security on all routes; existing sandbox UI origin checks and path validation; CORS allowlists preserved for both folded route families.

## Non-goals

- No changes to `aguiMapper.js`, `langGraphStream.js`, `auth.js`, `permissions.js`, `threads.js`, `protocol.js` (framework-free modules kept intact per the issue).
- No new npm dependencies.
- No frontend UI changes under `web/`.
- The ACP server (`src/acp/`) is a separate stdio protocol and is not part of this consolidation.