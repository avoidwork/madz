# Tasks

## 1. Dependencies & Config Schema

- [ ] 1.1 Add `@xterm/xterm`, `@xterm/addon-fit`, `ssh2`, `node-pty`, and `ws` to `package.json` dependencies and verify `npm install` succeeds
- [ ] 1.2 Create `src/config/schemas/web.js` with a Zod schema for the `web` section (enabled, host, port, mode, remote host/port/username, allowedOrigins, maxSessions, idleTimeoutMs) and verify the schema parses defaults
- [ ] 1.3 Register `WebSchema` in `src/config/schemas/index.js` and wire it into `ConfigSchema` in `src/config/config.js`, and verify `ConfigSchema.parse({})` includes the web defaults
- [ ] 1.4 Add the `web` section to `config.yaml` with production-safe defaults and verify the config loads

## 2. Web SSH Relay Server

- [ ] 2.1 Create `src/web/sshServer.js` exporting `createSshWebServer({ config, logger })` that serves the static terminal frontend at `GET /` and a WebSocket relay at `GET /ws`, and verify the module exports the function
- [ ] 2.2 Implement local PTY mode (spawn `/bin/bash` via node-pty, pipe bytes bidirectionally) and verify the session opens and closes
- [ ] 2.3 Implement remote SSH mode (connect out via ssh2 to the configured host) and verify the session opens and closes
- [ ] 2.4 Implement Origin validation on every WebSocket upgrade against `web.allowedOrigins`, rejecting mismatches with 403 before opening the session, and verify the unit test passes
- [ ] 2.5 Implement the concurrent session cap (`web.maxSessions`) and idle timeout (`web.idleTimeoutMs`) and verify the unit tests pass
- [ ] 2.6 Create the `web/` static frontend (single HTML page loading `@xterm/xterm` + `@xterm/addon-fit`, connecting to `/ws`) and verify it is served at `GET /`

## 3. Mode Branch & Docker Wiring

- [ ] 3.1 Add a `web` mode branch in `index.js` (mode detection around line 811) that starts the web server instead of rendering the TUI, and verify `--mode web` starts the server
- [ ] 3.2 Add `EXPOSE 3000` to the Dockerfile and an optional branch in `docker-entrypoint.sh` to start the web server when `MADZ_MODE=web`, and verify the entrypoint script parses

## 4. Tests

- [ ] 4.1 Add unit tests in `tests/unit/web/` for the WebSocket upgrade handler (Origin validation), session open/close lifecycle, and config schema (Zod), mocking node-pty/ssh2, and verify they pass
- [ ] 4.2 Add integration tests in `tests/integration/web/` that start the server in-process, open a WebSocket client, assert the PTY/SSH session is created and bytes flow both directions, and that the session is torn down on close, and verify they pass

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
