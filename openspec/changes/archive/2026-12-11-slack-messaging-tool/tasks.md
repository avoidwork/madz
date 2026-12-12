# Tasks

## 1. Setup

- [ ] 1.1 Add `@slack/web-api` and `@slack/socket-mode` to package.json and verify `npm install` succeeds and both packages resolve
- [ ] 1.2 Create `src/tools/slack/` directory structure and verify the module loads without error

## 2. Inbox Storage

- [ ] 2.1 Implement `src/tools/slack/inbox.js` with append/drain/dedupe/size-cap against `memory/tools/slack-inbox.json` (mirror webhook tool storage helpers) and verify unit tests cover append, drain-marks-read, event-ID dedupe, and cap eviction
- [ ] 2.2 Implement per-channel cursor persistence for the polling fallback and verify unit tests cover cursor save/resume without duplicates

## 3. Listener

- [ ] 3.1 Implement `src/tools/slack/listener.js` with Socket Mode connection, backoff reconnect, clean shutdown, and event→inbox persistence; verify unit tests cover event handling, dedupe on replay, and shutdown (mock the socket client)
- [ ] 3.2 Implement the polling fallback (`conversations.history` with persisted cursors) used when the socket is unavailable; verify unit tests cover fallback invocation and cursor advancement

## 4. Tool Implementation

- [ ] 4.1 Implement `src/tools/slack/index.js` provider factory (`createSlackProvider`/`getActiveProvider`/`validateProviderConfig`) with env-var credential validation (`SLACK_BOT_TOKEN`, `SLACK_APP_TOKEN`) and verify unit tests cover factory selection and missing-credential errors
- [ ] 4.2 Implement `src/tools/slack/tools.js` with `slackImpl`, single `tool()` action enum (`send`, `receive`, `listChannels`), Zod schema, and module-level `const config = loadConfig();`; verify unit tests cover all actions, schema rejection, and `receive` rejection in notify mode
- [ ] 4.3 Add JSDoc `@param`/`@returns` to all public functions and verify lint passes

## 5. Registration and Config

- [ ] 5.1 Register `slack` in `src/tools/index.js` (`TOOL_PERMISSIONS`, `TOOL_CLASSIFICATIONS`, `TOOLS`, `buildToolConfig` case gating on `config?.slack?.enabled === false`) and wire listener startup at registration for conversation mode; verify unit tests cover registration gating and listener startup conditions
- [ ] 5.2 Add `slack:` section to `config.yaml` (`enabled: false`, `mode: "notify"`, env-var credential references) and verify the config loader parses it

## 6. Integration Verification

- [ ] 6.1 Add `tests/integration/tools/slack.test.js` covering send to a test channel (mocked Web API) and synthetic inbox drain via `receive`; verify the integration test passes
- [ ] 6.2 Run `npm run test`, `npm run lint`, and `npm run coverage` and verify all pass with coverage maintained