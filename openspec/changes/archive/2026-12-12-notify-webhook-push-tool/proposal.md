# Proposal

## Why

The agent can be reached but cannot reach out. `webhook` is receive-oriented, and the `slack` tool is a full bidirectional messaging integration — inbox, Socket Mode listener, conversation mode — which is a different application category. Scheduled jobs and long-running builds have no way to push a message to a webhook endpoint.

## What Changes

- Add a `notify` tool that delivers one-way push messages to configured webhook endpoints: Slack incoming webhooks, Discord webhooks, and the Telegram bot API.
- Add a `notify` config section with an opt-in `enabled` flag (default `false`) and a `channels` record of named endpoints.
- Resolve endpoint URLs and credentials server-side from config. The tool schema accepts only a channel name and a message — never a URL.
- Validate configured channel URLs with `filterUrl` at config load; a rejected entry disables that channel only.
- Register `notify` in the tool registry with `network:outbound`, including `ORCHESTRATOR_TOOLS` so cron-driven jobs can reach it.
- Add no npm dependencies. All three providers are single `fetch` calls.

## Capabilities

### New Capabilities

- `notify-tool`: One-way push delivery to operator-configured webhook endpoints. Covers channel resolution from config, the no-URL-in-schema boundary, per-provider request shapes, timeout discipline, and the `{ ok, error }` result contract.

### Modified Capabilities

None. The `slack-tool` and `slack-inbox` specs are unaffected — `notify` shares no code path with them and adds no inbound capability.

## Impact

- **New**: `src/tools/notify/index.js`, `src/config/schemas/notify.js`, `tests/unit/tools/notify.test.js`, `tests/integration/tools/notify.test.js`.
- **Modified**: `src/config/schemas/index.js`, `src/config/config.js`, `config.yaml`, `src/tools/index.js` (import, `TOOLS`, `TOOL_PERMISSIONS`, `TOOL_CLASSIFICATIONS`, `ORCHESTRATOR_TOOLS`, `buildToolConfig()`).
- **Dependencies**: none added. `@slack/webhook` does not exist; `@slack/web-api` is already present and is not needed, because `notify` targets Slack incoming webhooks rather than the bot API.
- **Unaffected**: `src/tools/slack/`, `SlackSchema`, the Socket Mode listener, and the durable inbox.

## Non-goals

- No change to the `slack` tool or its schema.
- No inbound/receive capability of any kind.
- No new npm dependencies.
- No rate-limit backoff — HTTP 429 returns a structured error only.
- No subagent wiring. If `notify` is later added to a subagent, the tool list must be appended to that subagent's description per the subagent tool-visibility rule.