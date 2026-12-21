# Proposal

## Why

The madz container runs headless and launches its Ink TUI only over an SSH login. There is no way to drive the container's shell or TUI from a browser. This change adds a thin web transport — a browser terminal (xterm.js) relayed over a WebSocket to the container's own shell or an outbound SSH session — so the container's interactive surface is reachable from any browser without a local terminal client.

## What Changes

- Add a `web` config section (enabled, host, port, mode, remote host/port/username, allowedOrigins, maxSessions, idleTimeoutMs) with a Zod schema in `src/config/schemas/web.js`, registered in `src/config/schemas/index.js` and wired into `ConfigSchema` in `src/config/config.js`.
- Add a `web` mode branch in `index.js` (mode detection around line 811) that starts the web server instead of rendering the TUI.
- Add `src/web/sshServer.js` exporting `createSshWebServer({ config, logger })`, serving a static terminal bundle at `GET /` and a WebSocket relay at `GET /ws`.
- Add a `web/` static frontend (single HTML page loading `@xterm/xterm` + `@xterm/addon-fit`, connecting to `/ws`).
- Add dependencies: `@xterm/xterm`, `@xterm/addon-fit`, `ssh2`, `node-pty`, `ws`.
- Two relay modes: **local PTY** (default, spawns `/bin/bash` via node-pty, surfaces the existing TUI) and **remote SSH** (connects out via ssh2 to a configured host).
- Wire the Docker container: `EXPOSE 3000` in the Dockerfile and an optional branch in `docker-entrypoint.sh` to start the web server when `MADZ_MODE=web`.
- Security: bind to `0.0.0.0`, validate the Origin header on every WebSocket upgrade against `web.allowedOrigins` (default `http://localhost:3000`) and reject mismatches with 403 before opening the PTY/SSH session, cap concurrent sessions, enforce an idle timeout, no secrets in the web layer (credentials only via env vars), and treat remote-mode terminal output as untrusted.

## Capabilities

### New Capabilities

- `web-ssh-terminal`: The browser-based SSH terminal relay served from the madz container — the web server, the WebSocket relay, the local PTY / remote SSH session lifecycle, the Origin-validation security boundary, and the `web` config section that controls it.

### Modified Capabilities

- `config-system`: The `web` section is added to the top-level config schema and surfaced in `config.yaml`.

## Impact

- **Code**: `src/web/sshServer.js` (new), `web/` static frontend (new), `index.js` (mode branch), `src/config/schemas/web.js` (new), `src/config/schemas/index.js`, `src/config/config.js`, `config.yaml`.
- **Dependencies**: `@xterm/xterm`, `@xterm/addon-fit`, `ssh2`, `node-pty`, `ws` added to `package.json`.
- **Docker**: `Dockerfile` (EXPOSE 3000), `docker-entrypoint.sh` (MADZ_MODE=web branch).
- **Tests**: `tests/unit/web/` (WebSocket upgrade handler, session lifecycle, config schema) and `tests/integration/web/` (in-process server, WS client, bidirectional bytes, session teardown).

## Non-goals

- No login, no user system, no authentication. The defense is Origin validation, not authentication.
- No new UI beyond the terminal relay; the existing Ink TUI is surfaced as-is.
- Not building a chat UI (the earlier Fastify + Vite plan is explicitly replaced).
- Not adopting wetty/ttyd/gotty as the primary path.
