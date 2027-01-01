# Tasks

## 1. Config collapse (webRelay nesting)

- [ ] 1.1 Extend `src/config/schemas/webRelay.js` with nested `agui` and `agentProtocol` sub-sections (enabled, allowedOrigins, maxConnections, streamEnabled / maxBodySize, maxConcurrentRuns; no host/port). Verify: `node -e "import('./src/config/schemas/webRelay.js').then(m => console.log(JSON.stringify(m.WebRelaySchema.parse({}))))"` shows the nested defaults.
- [ ] 1.2 Delete `src/config/schemas/agui.js`; remove its import and the `agui: AguiSchema.default({})` registration from `src/config/config.js`; confirm `src/config/schemas/index.js` has no agui reference. Verify: `npm test -- tests/unit/config` passes and `grep -rn "schemas/agui" src/ tests/` finds nothing.
- [ ] 1.3 Update `config.yaml`: replace the top-level `agui:` and `agentProtocol:` blocks with nested `agui:` / `agentProtocol:` keys under `webRelay:` (keeping the env-var documentation comment for MADZ_AGENT_PROTOCOL_*). Verify: `node -e "import('./src/config/loader.js').then(m => { const c = m.loadConfig(); console.log(c.webRelay.agui.enabled, c.webRelay.agentProtocol.enabled); })"` prints `false false`.

## 2. AG-UI handler factory

- [ ] 2.1 Refactor `src/web/aguiServer.js`: export `createAguiHandler({ config, dispatchProvider, resumeProvider, getState })` returning an async `(req, res)` handler with the same routing (POST /agui, POST /agui/stream, GET /agui/health, OPTIONS preflight), SSE framing, CORS, rate limit, and validation; remove the `createServer` wrapper and `close()`. Keep JSDoc on the public factory. Verify: `node --test tests/unit/web/aguiServer.test.js` passes after task 5.1 re-targets it.
- [ ] 2.2 Migrate `tests/unit/web/aguiServer.test.js` to exercise `createAguiHandler` inside a minimal `node:http` test server, preserving every existing assertion (SSE ordering, CORS allow/deny, 429, 400, streamEnabled 404, health). Verify: `node --test tests/unit/web/aguiServer.test.js` passes with the same test count.

## 3. Agent Protocol handler factory

- [ ] 3.1 Refactor `src/agentProtocol/server.js`: export `createAgentProtocolHandler({ config, dispatchProvider, threadStore, runManager })` returning an async `(req, res)` handler with the same routes (/ok, /runs/wait, /runs/stream, /runs/:id/status, /threads*, /store/items*, /assistants), auth chain, role checks, ownership, namespace scoping, body caps, and CORS; remove the `createServer` wrapper and `close()`. Update `src/agentProtocol/index.js` barrel export. Keep JSDoc. Verify: `node --test tests/unit/agentProtocol/` passes after task 5.2 re-targets it.
- [ ] 3.2 Migrate `tests/unit/agentProtocol/server.test.js`, `integration.test.js`, and `tests/unit/run/status-endpoint.test.js` to exercise `createAgentProtocolHandler` inside a minimal test server, preserving every assertion (auth 401, roles 403, ownership 404, body caps 413/415/400, concurrency 429, thread conflict 409, SSE events). Verify: `node --test tests/unit/agentProtocol/ tests/unit/run/status-endpoint.test.js` passes.

## 4. Consolidated server mounting

- [ ] 4.1 Extend `createSshWebServer` in `src/web/sshServer.js` with optional `agui`, `agentProtocol`, `dispatchProvider`, `resumeProvider`, `getState`, `threadStore`, `runManager` options; mount the AG-UI handler (when enabled + dispatchProvider present) and the Agent Protocol handler (when enabled + dispatchProvider present) in the request chain after the sandbox intercept and before woodland. Update the JSDoc. Verify: `node --test tests/unit/web/sshServer.test.js` passes unchanged.
- [ ] 4.2 Update `index.js`: delete `runAguiServer` and `runAgentProtocolServer`; add a consolidated server startup after bootstrap that starts `createSshWebServer` with the agent-engine dependencies when `config.webRelay.enabled`; route `--mode agui` and `--mode serve` to it. Reduce `src/web/relay.js` to the thin terminal+sandbox launcher (update its header comment). Verify: `node index.js --help` works and `grep -n "runAguiServer\|runAgentProtocolServer" index.js` finds nothing.

## 5. Test migration completion and integration test

- [ ] 5.1 (covered by 2.2) — aguiServer tests re-targeted.
- [ ] 5.2 (covered by 3.2) — agentProtocol tests re-targeted.
- [ ] 5.3 Add `tests/integration/web-surface-consolidation.test.js`: start ONE `createSshWebServer` with agent options and a pty mock on port 0; assert `/agui/health` 200, `POST /agui` SSE stream (RUN_STARTED → RUN_FINISHED), `GET /ok` 200, `POST /runs/wait` 200 with run result, and a sandbox API route responds — all on the same port. Verify: `node --test tests/integration/web-surface-consolidation.test.js` passes.

## 6. madz-web removal and docs

- [ ] 6.1 Delete the `madz-web/` directory; create `docs/REFERENCE_USESTREAM.md` carrying the MadzStreamPanel.jsx reference and the README's integration guide + security guidance (setup, hook usage, subagent discovery, custom state projections, CORS/no-credentials/XSS). Verify: `ls madz-web` fails and `grep -c "useStream" docs/REFERENCE_USESTREAM.md` is ≥ 1.
- [ ] 6.2 Update `docs/CONFIGURATION.md` (webRelay nested agui/agentProtocol + migration note), `docs/WEB_STREAMING.md` (single port, route paths, link to REFERENCE_USESTREAM.md), `docs/OVERVIEW.md` (src layout table), `docs/FLOWS.md` (startup flow), and minimal touch-ups to `docs/DOCKER.md`, `docs/FEATURES.md`, `docs/THREAT_MODEL.md`, `docs/DEVELOPMENT.md`. Verify: `grep -rn "3001\|8123" docs/` shows only historical/migration notes.

## 7. Integration verification

- [ ] 7.1 Run the migrated unit tests, the new integration test, `npm run lint`, and `npm run coverage`; confirm the app starts (`timeout 10 node index.js --mode serve` with webRelay enabled config does not crash on startup). Verify: all commands exit 0.

## Workflow follow-up

- Archive the change with spec sync after implementation and audit pass.
- Update the PR title/description via `gh api` and post the audit results as a PR comment.