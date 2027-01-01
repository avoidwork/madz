# Tasks

## 1. Delivery hook module

- [ ] 1.1 Create `src/agent/webhookNotifyMiddleware.js` exporting `createWebhookNotifyMiddleware({ config, deliver })` (langchain middleware) plus pure helpers `mapTaskStatus(status)` (success→completed; error/timeout/cancelled→failed; waiting→waiting; unknown→null) and `extractTaskEvent(message)` (getNotificationMetadata with `async_subagent` source, deprecated `deepagents_notification` fallback, defensive shape check). JSDoc on all public APIs. Verify: module imports cleanly; helpers covered by unit tests.
- [ ] 1.2 Implement the middleware's model-call hook: scan the request message window for task notifications, dedup per `taskId:runId:event` (bounded Set), map status, invoke `deliverWebhook(event, config, { _allowlist: config.api?.allowlist ?? [] })` fire-and-forget with a logging `.catch`; skip malformed events with a debug log. Verify: unit tests for dedup, malformed skip, error isolation, enabled-toggle no-op.
- [ ] 1.3 Register the middleware in `createDeepAgentsOrchestrator` (src/agent/deepAgents.js) only when `config.webhooks?.enabled === true`, and add startup `validateWebhookEndpoints(config.webhooks, config.api?.allowlist ?? [])` next to the email-provider validation block. Verify: unit test asserting registration gate and startup validation call (mocked deliverWebhook/validateWebhookEndpoints or config-driven).

## 2. Unit tests

- [ ] 2.1 Write `tests/unit/agent/webhookNotifyMiddleware.test.js` covering: status mapping table, notification extraction (metadata + deprecated key + malformed), endpoint selection via events/`*`, enabled toggle, secret/timeout/maxAttempts passthrough to deliverWebhook, dedup across repeated observations, concurrent notifications, delivery-error isolation. Follow existing test conventions (node --test, mocked externals). Verify: `node --test tests/unit/agent/webhookNotifyMiddleware.test.js` passes.

## 3. Integration test

- [ ] 3.1 Write `tests/integration/webhookDeliveryWiring.test.js` with a local HTTP receiver on 127.0.0.1: drive the hook with a synthetic async-subagent notification, verify the signed POST arrives with a valid `X-Webhook-Signature-256`, retry per `maxAttempts` on 5xx, event filtering (non-subscribed endpoint receives nothing), no-endpoints no-op, bad-URL skip, missing-secret unsigned delivery, and concurrent completions. Verify: `node --test tests/integration/webhookDeliveryWiring.test.js` passes; server closed in teardown.

## 4. Docs

- [ ] 4.1 Update docs/FEATURES.md and docs/CONFIGURATION.md: remove the "**Module implemented; production wiring pending**" caveat, describe the live wiring (async subagent lifecycle events, startup validation, allowlist enforcement) and the documented sync-subagent limitation. Verify: `grep -c "wiring pending" docs/FEATURES.md docs/CONFIGURATION.md` returns 0.

## 5. Verification

- [ ] 5.1 Run the existing webhook tests plus the new ones and lint: `node --test tests/unit/sandbox/webhookDelivery.test.js tests/unit/agent/webhookNotifyMiddleware.test.js tests/integration/webhookDeliveryWiring.test.js` and `npm run lint`. Verify: all pass.

## Workflow follow-up

- Archive the change via the create-feature pipeline (sync delta specs into main specs).