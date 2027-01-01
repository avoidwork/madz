# Tasks

## 1. Config schema

- [ ] 1.1 Create `src/config/schemas/webhooks.js` exporting `WebhookEndpointSchema` and `WebhooksSchema` (zod). `WebhooksSchema`: `enabled` (boolean, default false), `timeout` (coerced positive int, default 30000), `maxAttempts` (coerced positive int, default 3), `endpoints` (record of `WebhookEndpointSchema`, default {}). `WebhookEndpointSchema`: `url` (z.string().url()), `events` (array of strings, default ["*"]), `secret` (optional string, env-resolved). Verify: schema parses a valid config and rejects an invalid URL.

## 2. Wire schema into ConfigSchema

- [ ] 2.1 Export `WebhooksSchema`/`WebhookEndpointSchema` from `src/config/schemas/index.js` and add `webhooks: WebhooksSchema.default({})` to `ConfigSchema` in `src/config/config.js`. Verify: `loadConfig()` returns a `webhooks` section with defaults.

## 3. URL validation helper

- [ ] 3.1 Add `validateWebhookEndpoints(webhooksConfig)` to `src/sandbox/webhookDelivery.js` (mirroring `validateNotifyChannels`): run each endpoint URL through `filterUrl` from `src/sandbox/urlFilter.js`, drop disallowed endpoints, log rejections with `redactUrl`. Verify: a disallowed URL is dropped and an allowed URL is kept.

## 4. Signing and payload

- [ ] 4.1 Implement `signPayload(body, secret)` (HMAC-SHA256, returns `sha256=<hex>`) and `buildPayload(event)` (idempotency `id`, `event`, `taskId`, `runId`, `agentName`, `timestamp`, `details`) in `src/sandbox/webhookDelivery.js`. Verify: signature verifies with the same secret; payload shape matches the spec.

## 5. Delivery with retry

- [ ] 5.1 Implement `deliverWebhook(event, config, options)` in `src/sandbox/webhookDelivery.js`: select endpoints subscribed to the event, validate URLs, sign, POST with `X-Webhook-Signature-256` header, retry up to `maxAttempts` with exponential backoff on 5xx/network/timeout (not 4xx except 429), bound each attempt by AbortController timeout, log outcomes with redacted URL. Accept `_fetch` and `_config` overrides for tests. Verify: a 5xx triggers retries; a 4xx does not; a timeout is retryable.

## 6. Document the config section

- [ ] 6.1 Add a commented `webhooks:` section to `config.yaml` documenting `enabled`, `timeout`, `maxAttempts`, and `endpoints` (with the env-resolved secret note). Append-only — existing content untouched. Verify: section present, prior content intact.

## 7. Tests

- [ ] 7.1 Create `tests/unit/sandbox/webhookDelivery.test.js` (node:test + assert): cover `signPayload` correctness, `buildPayload` shape, `validateWebhookEndpoints` allowlist rejection, and `deliverWebhook` retry behavior (5xx retried, 4xx not retried, timeout retryable) using a mocked `_fetch`. Verify: `node --test tests/unit/sandbox/webhookDelivery.test.js` passes.

## 8. Verification

- [ ] 8.1 Run the new unit test and `npm run lint`. Verify: all pass, no forbidden patterns.

## Workflow follow-up

- Archive this change via the openspec archive workflow (sync delta specs into main specs).