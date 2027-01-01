# Proposal: Webhook Delivery for Async Subagent Notifications

## Why

The async subagent infrastructure supports `notifyParent` for supervisor notification, but there is no mechanism to deliver results to external services (Slack, HTTP endpoints, custom webhooks). Without webhook delivery, long-running background tasks produce results that only the orchestrator sees — no integration with external alerting or workflow systems.

This change adds a parallel notification path: a `webhooks` config section and a delivery module that fires on async task state changes (completed, failed, waiting), signing payloads with HMAC-SHA256 and retrying with exponential backoff.

## What Changes

- **New config section `webhooks`** — a zod schema (`src/config/schemas/webhooks.js`) defining named webhook endpoints. Each entry carries a `url` (validated against the outbound URL allowlist), a `secret` (resolved from environment, never committed), and an `events` array (`completed`, `failed`, `waiting`, or `*`). Wired into `ConfigSchema` in `src/config/config.js` and exported from `src/config/schemas/index.js`.
- **New delivery module** — `src/sandbox/webhookDelivery.js` exporting `deliverWebhook(event, config, options)`. It selects endpoints subscribed to the event, signs the JSON body with HMAC-SHA256, POSTs it with an `X-Webhook-Signature-256` header, and retries up to 3 times with exponential backoff on 5xx/network failures (never on 4xx except 429). Each attempt is bounded by an AbortController timeout.
- **URL validation** — Every endpoint URL is validated against `filterUrl` from `src/sandbox/urlFilter.js` at config load and again at delivery time, preventing SSRF. A rejected endpoint is dropped, never fetched.
- **Secret handling** — Secrets come from environment variables (`WEBHOOKS_<NAME>_SECRET`); they are never stored in `config.yaml` and never logged. URLs are redacted in logs via the `redactUrl` pattern from `src/sandbox/notifyChannels.js`.
- **Observability** — Delivery attempts and outcomes (success/failure, attempt count, HTTP status) are logged at debug/warn level. The payload body and secret are never logged.
- **Tests** — Unit tests in `tests/unit/sandbox/webhookDelivery.test.js` covering HMAC signing, payload shape, retry/backoff, URL allowlist rejection, and secret redaction.

## Impact

- Affected specs: new `webhook-delivery` capability.
- Affected code: new `src/config/schemas/webhooks.js`, new `src/sandbox/webhookDelivery.js`, `src/config/config.js`, `src/config/schemas/index.js`, `config.yaml` (document the section), new tests.
- No new npm packages — uses Node.js built-in `crypto` for HMAC and global `fetch` for delivery.
- The existing `src/tools/webhook/` tool (webhook *registration* management) is untouched; this is a separate *delivery* path.

## Non-Goals

- No message-queue infrastructure (Redis/RabbitMQ) — rejected by the issue as too heavy for a notification feature.
- No polling-based notification — rejected as adding latency and wasting resources.
- No modification of the deepagents library's internal `notifyParent` mechanism — madz adds a parallel path.
- No live integration testing against a real external receiver (requires network + credentials; out of CI scope).