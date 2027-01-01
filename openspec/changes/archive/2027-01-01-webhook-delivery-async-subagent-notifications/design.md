# Design: Webhook Delivery for Async Subagent Notifications

## Context

madz's async subagent infrastructure (deepagents `start_async_task` / `check_async_task`) lets the orchestrator launch background tasks on remote Agent Protocol servers. When a task finishes, fails, or pauses for human input, deepagents wakes the *parent* agent via `notifyParent` — but that path only reaches the orchestrator. External services (Slack, HTTP endpoints, custom alerting) have no way to learn about these state changes.

This design adds a parallel delivery path: a config-driven webhook delivery module that signs and POSTs task-state events to operator-configured endpoints.

## Goals

- Deliver async task state changes (`completed`, `failed`, `waiting`) to external webhook endpoints.
- Sign every payload with HMAC-SHA256 so receivers can verify authenticity.
- Retry transient failures with exponential backoff; never retry permanent client errors.
- Prevent SSRF by validating every endpoint URL against the outbound allowlist.
- Keep secrets out of config files and logs.

## Decisions

### 1. Config section shape

A new top-level `webhooks` section, mirroring the `notify` section's structure (named entries, env-resolved credentials):

```yaml
webhooks:
  enabled: false        # opt-in; WEBHOOKS_ENABLED
  timeout: 30000        # per-attempt timeout ms; WEBHOOKS_TIMEOUT
  maxAttempts: 3        # delivery attempts; WEBHOOKS_MAX_ATTEMPTS
  endpoints: {}         # named endpoints; dynamic keys via env
```

Each endpoint entry:

```yaml
endpoints:
  alerts:
    url: https://hooks.example.com/madz   # validated against allowlist
    events: [completed, failed, waiting]  # or ["*"]
    # secret comes from WEBHOOKS_ENDPOINTS_ALERTS_SECRET — never here
```

The secret is resolved from the environment by the config loader's env materialization (`WEBHOOKS_ENDPOINTS_<NAME>_SECRET`), following the same pattern as `notify.channels` URLs. It is never stored in `config.yaml`.

### 2. Delivery module location

`src/sandbox/webhookDelivery.js` — colocated with `notifyChannels.js` and `urlFilter.js`, since it is a sandbox-level outbound-delivery concern that depends on the URL allowlist. It exports:

- `signPayload(body, secret)` — returns the `sha256=<hex>` HMAC-SHA256 signature.
- `buildPayload(event)` — normalizes a task event into the delivery JSON shape.
- `deliverWebhook(event, config, options)` — selects subscribed endpoints, signs, POSTs, retries.

### 3. Payload shape

```json
{
  "id": "<taskId>:<runId>:<attempt>",
  "event": "completed",
  "taskId": "...",
  "runId": "...",
  "agentName": "...",
  "timestamp": "2027-01-01T00:00:00.000Z",
  "details": { }
}
```

The `id` doubles as an idempotency key (task + run + attempt) so receivers can deduplicate retries.

### 4. Signing

HMAC-SHA256 over the raw JSON body string, sent in `X-Webhook-Signature-256: sha256=<hex>`. This matches the convention already used by `src/tools/webhook/index.js` (`verifyWebhook`), so existing receivers that verify GitHub-style signatures work unchanged.

### 5. Retry policy

Up to `maxAttempts` (default 3) attempts. Exponential backoff: 1s, 2s, 4s between attempts. Retry on network errors, timeouts, and 5xx responses. Do **not** retry on 4xx responses except 429 (rate limited). Each attempt is bounded by an AbortController timeout (`webhooks.timeout`).

### 6. URL validation

Every endpoint URL passes through `filterUrl(url, allowlist)` from `src/sandbox/urlFilter.js` at config load (via a `validateWebhookEndpoints` helper, mirroring `validateNotifyChannels`) and again at delivery time. Disallowed URLs are dropped and logged (redacted), never fetched.

### 7. Secret handling

Secrets are resolved from environment variables only. They are never written to `config.yaml`, never included in logs, and never sent in the payload — only the HMAC signature derived from them is transmitted. URLs are redacted in logs via `redactUrl`.

## Risks / Trade-offs

- **SSRF** — Mitigated by `filterUrl` allowlist validation at load and delivery time.
- **Duplicate delivery on retry** — Mitigated by the idempotency `id` in the payload; receivers can dedupe.
- **Hung endpoint** — Mitigated by per-attempt AbortController timeout.
- **Secret leakage** — Mitigated by env-only secrets and log redaction.
- **No live integration test** — Live delivery against a real receiver requires network + credentials; unit tests mock `fetch` instead. This is consistent with the existing `notify` tool's test strategy.

## Migration

None — the feature is opt-in (`webhooks.enabled` defaults to false) and adds a new config section. Existing deployments are unaffected until they configure endpoints.