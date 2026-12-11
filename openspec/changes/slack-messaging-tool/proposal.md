# Proposal

## Why

Users need to push notifications from the harness to Slack (build results, scheduled reports, alerts) and, for interactive setups, receive inbound Slack messages (questions, commands, mentions) — without leaving the tool environment. No Slack integration exists today (issue #2112).

## What Changes

- Add a new `src/tools/slack/` tool with two modes:
  - **Unidirectional (`notify`, default):** `send` and `listChannels` actions via `@slack/web-api`.
  - **Bidirectional (`conversation`):** adds a `receive` action backed by an inbox pattern — a background Socket Mode listener persists inbound events to a durable inbox; `receive` drains it.
- Add `src/tools/slack/inbox.js` (durable inbox storage, dedupe by event ID, size cap) and `src/tools/slack/listener.js` (Socket Mode connection with backoff reconnect, clean shutdown, polling fallback via `conversations.history` cursors).
- Register the tool in `src/tools/index.js` (`TOOL_PERMISSIONS`, `TOOL_CLASSIFICATIONS`, `TOOLS`, `buildToolConfig` gating on `config?.slack?.enabled === false`).
- Add a `slack:` section to `config.yaml`: `enabled: false` (default off), `mode: "notify"`, env-var credential references (`SLACK_BOT_TOKEN`, `SLACK_APP_TOKEN`).
- Add dependencies: `@slack/web-api` (v8.5.0+), `@slack/socket-mode` (v3.2.0+).

## Non-goals

- OAuth flows, slash commands, interactive components (buttons/modals), reaction handling.
- Thread replies beyond top-level messages.
- Slack App Manifest generation.

## Capabilities

### New Capabilities

- `slack-tool`: Slack messaging tool — mode selection (notify/conversation), send/listChannels actions, credential and config gating, Zod-validated inputs.
- `slack-inbox`: Durable inbound-event inbox — Socket Mode listener lifecycle, event persistence with dedupe and size cap, drain-on-receive, polling fallback with persisted cursors, untrusted-content sanitization.

### Modified Capabilities

(none)

## Impact

- **Code:** new `src/tools/slack/` directory (index.js, tools.js, inbox.js, listener.js); `src/tools/index.js` registration; `config.yaml` new section.
- **Dependencies:** `@slack/web-api`, `@slack/socket-mode` added to package.json.
- **Tests:** `tests/unit/tools/slack/` (factory, tool, inbox, mode gating) and `tests/integration/tools/slack.test.js`.
- **Runtime:** conversation mode starts a background WebSocket listener for the process lifetime; notify mode has no background activity.