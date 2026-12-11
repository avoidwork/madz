# Design

## Context

See proposal.md — Why. The harness registers tools in `src/tools/index.js` with permission tiers; tools are plain async functions with Zod input schemas. The email tool (`src/tools/email/`) is the closest pattern: provider factory in `index.js`, single `tool()` with action-enum dispatch in `tools.js`, module-level `const config = loadConfig();` (the loader caches in `cachedConfig`). The webhook tool (`src/tools/webhook/index.js`) shows the durable-JSON storage pattern under `memory/tools/`. Tools are request/response — there is no daemon or inbound-event dispatch infrastructure.

## Goals / Non-Goals

**Goals:**
- One tool, two modes, minimal surface: notify (send/listChannels) and conversation (+receive).
- Bidirectional receive that fits the request/response tool model.
- Graceful degradation when the WebSocket is unavailable.

**Non-Goals:**
- OAuth, slash commands, interactive components, reactions, thread replies.
- A general-purpose event bus — the inbox is Slack-specific.

## Decisions

### Inbox pattern over blocking listener
A Socket Mode WebSocket is a persistent connection; tool calls are request/response. The listener writes events to a durable inbox (`memory/tools/slack-inbox.json`); `receive` drains it. Alternative considered: a blocking `receive` that waits on the socket — rejected because it ties up the tool call for an unbounded time and dies with the process.

### Storage mirrors the webhook tool
JSON file under `memory/tools/` with load/save helpers, dedupe by Slack event ID, size cap with oldest-read eviction. Alternative: SQLite — rejected as heavier than needed for an event queue of this size.

### Listener lifecycle at registration
`buildToolConfig` only assembles tool definitions, so listener startup is wired where the tool is registered (gated on mode=conversation + `SLACK_APP_TOKEN`). Backoff reconnect; clean shutdown on process exit. Alternative: separate daemon process — rejected; the harness is a single long-lived process.

### Polling fallback with persisted cursors
When the socket fails beyond the retry budget, `receive` polls `conversations.history` with a per-channel cursor persisted alongside the inbox. Alternative: hard failure — rejected; bidirectionality should degrade, not break.

### Bot token over Incoming Webhooks for default path
Webhooks are single-channel locked and can't list channels. The bot token (`SLACK_BOT_TOKEN`) allows channel flexibility. Webhook URL remains a documented lighter alternative.

### One tool with a mode flag over two tools
The send path is identical; mode gating keeps the surface small. `receive` is rejected with a clear error in notify mode.

## Risks / Trade-offs

- [Socket Mode WebSocket in a CLI harness may be flaky across networks] → Backoff reconnect + polling fallback; inbox persists events across restarts.
- [CI cannot hold a live WebSocket to Slack] → Integration test injects synthetic events into the inbox; Socket Mode e2e is manual against a test workspace.
- [Inbox growth] → Size cap with oldest-read eviction; dedupe by event ID.
- [Untrusted inbound content] → Sanitize before surfacing; treat as data, never instructions.
- [Rate limits on polling fallback] → Persist cursors so polls are incremental; surface Slack rate-limit errors cleanly.

## Migration Plan

Greenfield — no migration. Rollback is disabling `config.slack.enabled` (default false, so no behavior change unless explicitly enabled).