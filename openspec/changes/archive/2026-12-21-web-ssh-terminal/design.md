# Design

## Context

The madz container runs headless and launches its Ink TUI only over an SSH login. The engine already runs headless and the container already launches the TUI on SSH login; the web layer is a transport over that existing shell, not a new UI. See proposal.md for motivation. The config system loads `config.yaml` via `src/config/loader.js`, validates against Zod schemas in `src/config/schemas/` aggregated by `src/config/schemas/index.js`, and wires into `ConfigSchema` in `src/config/config.js`. The entry point `index.js` detects mode around line 811.

## Goals / Non-Goals

**Goals:**
- Provide a thin web transport (browser terminal → WebSocket → shell/SSH session) over the existing container shell/TUI.
- Support two relay modes: local PTY (default) and remote SSH.
- Defend against cross-site WebSocket hijacking via Origin validation, with no login/user system.
- Keep the relay minimal (~200 lines) with a small dependency footprint.

**Non-Goals:**
- No login, no user system, no authentication.
- No new UI beyond the terminal relay.
- Not building a chat UI (the earlier Fastify + Vite plan is replaced).
- Not adopting wetty/ttyd/gotty as the primary path.

## Decisions

### Custom relay over pre-packaged solutions
Build a small custom relay in `src/web/sshServer.js` rather than adopting wetty/wssh/webssh2. Rationale: the relay is a thin transport over the existing container shell/TUI, and a custom relay keeps the dependency footprint minimal. Alternatives considered: wetty (heavier standalone app with its own auth/UI), ttyd/gotty (not Node-native).

### Plain `http` + `ws` over Fastify
Use Node's built-in `http` module with the `ws` library for the WebSocket upgrade, rather than Fastify. Rationale: the surface is a single static route and a single WebSocket endpoint; a full framework adds weight. The `ws` library handles the upgrade handshake and Origin validation cleanly.

### Local PTY as default mode
Default `web.mode` to `local`, spawning `/bin/bash` via `node-pty`. Rationale: no credentials required and it surfaces the existing TUI directly. Remote mode (`ssh2`) is configurable for external hosts.

### Origin validation as the primary CSWSH defense
Validate the `Origin` header on every WebSocket upgrade against `web.allowedOrigins` (default `http://localhost:3000`), rejecting mismatches with 403 before opening the PTY/SSH session. Rationale: the container must bind to `0.0.0.0` for reachability, so the port is reachable from the network by design; Origin validation is the defense against another application hijacking the interface. Do not rely on `Sec-WebSocket-Protocol` or a cookie alone.

### Credentials only via env vars
Remote-mode credentials come from `WEB_SSH_PASSWORD` / `WEB_SSH_PRIVATE_KEY` env vars, never from config or the URL. The web server never exposes `process.env` or the config object over any endpoint.

### Session lifecycle
One PTY/SSH session per WebSocket connection. Cap concurrent sessions via `web.maxSessions`. Enforce an idle timeout via `web.idleTimeoutMs` that closes stale sessions. Tear down the session when the socket closes.

## Risks / Trade-offs

- [Remote-mode terminal output is untrusted] → Treat remote-mode output as untrusted; local-mode output is trusted (the container's own shell).
- [Resource exhaustion / DoS from many sockets] → Cap concurrent sessions (`web.maxSessions`) and enforce idle timeouts.
- [node-pty requires a build toolchain] → The Dockerfile already installs `build-essential`; node-pty builds in the container.
- [Browser terminal is a larger attack surface than SSH-only] → Origin validation is the primary defense; no secrets in the web layer; no login/user system introduced.

## Migration Plan

- Add the `web` config section (defaults disabled) so existing deployments are unaffected.
- Add the `web` mode branch and Docker wiring; the container exposes port 3000 only when web mode is enabled.
- Rollback: disable `web.enabled` or remove the `web` mode branch; no data migration required.

## Open Questions

None.
