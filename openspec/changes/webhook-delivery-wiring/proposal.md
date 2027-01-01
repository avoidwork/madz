# Proposal

## Why

The webhook delivery module (`src/sandbox/webhookDelivery.js`) and the `webhooks` config schema
ship tested but inert — zero production callers (issue #2918). Operators who configure
`webhooks.endpoints` get silence: async subagent completion notifications never fire. A module
with no caller is not a delivered feature.

## What Changes

- Add a webhook notification hook that observes async subagent task notifications (the deepagents
  SDK's terminal-state emission point: notification messages marked `lc_source:
  "async_subagent"`) and invokes `deliverWebhook` for each subscribed endpoint.
- Map SDK task statuses to webhook events: `success`→`completed`, `error`/`timeout`/`cancelled`→
  `failed`, `waiting`→`waiting`.
- Gate all delivery on `webhooks.enabled` (master toggle); when disabled the hook is inert.
- Validate configured endpoints with `validateWebhookEndpoints` at orchestrator startup so
  misconfigured endpoints are logged before any run begins.
- Pass the outbound URL allowlist (`api.allowlist`) into delivery so URL validation is enforced at
  delivery time, not only at load.
- Deduplicate deliveries per (taskId, runId, event) so one outcome fires once.
- Update docs/FEATURES.md and docs/CONFIGURATION.md to remove the "wiring pending" caveat.

No new config keys. No changes to the delivery module's behavior or the `webhooks` schema.

## Non-goals

- Sync (inline) subagent lifecycle events — the SDK exposes no terminal-state emission point for
  them; hooking would require patching SDK internals. Documented limitation.
- New webhook event types, endpoint auth schemes, or delivery-module refactors.
- Persisting delivery state across restarts (dedup is per-process).

## Capabilities

### New Capabilities

- `webhook-lifecycle-hook`: Wires the existing webhook delivery module into the orchestrator:
  observes async subagent task notifications, maps statuses to webhook events, selects endpoints
  by subscription, gates on `webhooks.enabled`, validates endpoints at startup, and isolates
  delivery failures from the agent run.

### Modified Capabilities

- `webhook-delivery`: The delivery contract gains a production call path — delivery is invoked by
  the lifecycle hook with the outbound URL allowlist enforced at delivery time, and startup
  validation logs rejected endpoints before any run begins.

## Impact

- **Code:** new `src/agent/webhookNotifyMiddleware.js` (hook + status mapping + dedup);
  `src/agent/deepAgents.js` (register hook, startup validation); docs/FEATURES.md,
  docs/CONFIGURATION.md (caveat removal).
- **Dependencies:** none new — `deepagents` and `@langchain/core` already provide the notification
  contract (`getNotificationMetadata`).
- **Config:** none — existing `webhooks` section only.
- **Tests:** new unit test mirroring the hook module; new integration test with a local HTTP
  receiver.