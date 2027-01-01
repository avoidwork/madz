# webhook-delivery Specification

## Purpose

Defines the webhook delivery contract for async subagent task notifications: a config-driven set of named endpoints, HMAC-SHA256 payload signing, retry with exponential backoff, and SSRF-safe URL validation.

## Requirements

### Requirement: Webhook endpoints are configured and validated

The project SHALL provide a `webhooks` config section defining named webhook endpoints. Each endpoint SHALL declare a `url` and an `events` array; its signing secret SHALL be resolved from the environment and never stored in committed config. Every endpoint URL SHALL be validated against the outbound URL allowlist at config load, and endpoints with disallowed URLs SHALL be rejected.

#### Scenario: Endpoint URL is validated against the allowlist

- **WHEN** a configured endpoint URL fails the outbound URL allowlist check
- **THEN** the endpoint is rejected and never fetched, and the rejection is logged with the URL redacted

#### Scenario: Secret is never committed

- **WHEN** the `config.yaml` file is inspected
- **THEN** it contains no webhook secret values; secrets are resolved from environment variables only

### Requirement: Delivery payloads are signed with HMAC-SHA256

The delivery module SHALL sign each payload with HMAC-SHA256 using the endpoint's secret and transmit the signature in an `X-Webhook-Signature-256` header of the form `sha256=<hex>`. The signature SHALL be verifiable by a receiver holding the same secret.

#### Scenario: Signature verifies against the secret

- **WHEN** a payload is signed and the signature is recomputed with the same secret
- **THEN** the recomputed signature matches the transmitted signature

#### Scenario: Payload shape is stable

- **WHEN** a task event is delivered
- **THEN** the payload contains an idempotency `id`, the `event` type, `taskId`, `runId`, `agentName`, a `timestamp`, and a `details` object

### Requirement: Delivery retries transient failures with backoff

The delivery module SHALL retry a failed delivery up to a configured maximum number of attempts (default 3) using exponential backoff. It SHALL retry on network errors, timeouts, and 5xx responses, and SHALL NOT retry on 4xx responses other than 429. Each attempt SHALL be bounded by a timeout.

#### Scenario: 5xx response is retried

- **WHEN** an endpoint returns a 5xx response
- **THEN** the delivery is retried up to the maximum attempt count with increasing backoff

#### Scenario: 4xx response is not retried

- **WHEN** an endpoint returns a 4xx response other than 429
- **THEN** the delivery is not retried and the failure is reported

#### Scenario: Hung endpoint times out

- **WHEN** an endpoint does not respond within the per-attempt timeout
- **THEN** the attempt is aborted and treated as a retryable failure

### Requirement: Secrets and payloads are never logged

The delivery module SHALL NOT log webhook secrets, raw payload bodies, or unredacted endpoint URLs. Delivery attempts and outcomes SHALL be logged at debug/warn level with the URL redacted.

#### Scenario: Logs exclude sensitive data

- **WHEN** a delivery is attempted and logged
- **THEN** the log line contains no secret, no payload body, and only the redacted URL origin

### Requirement: Delivery is invoked from the production call path

The delivery module SHALL be invoked by the orchestrator's lifecycle hook when an async subagent
task reaches a terminal state, gated on `webhooks.enabled`. The module's signing, retry, and
validation behavior SHALL be unchanged by the wiring.

#### Scenario: Wired delivery signs and retries per configuration

- **WHEN** the lifecycle hook delivers an event to a configured endpoint that returns a 5xx
- **THEN** the request carries a valid `X-Webhook-Signature-256` header and is retried up to the
  configured `maxAttempts` with the configured per-attempt `timeout`
