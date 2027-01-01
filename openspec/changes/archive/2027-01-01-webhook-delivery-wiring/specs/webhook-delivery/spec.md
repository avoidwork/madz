# webhook-delivery

## ADDED Requirements

### Requirement: Delivery is invoked from the production call path

The delivery module SHALL be invoked by the orchestrator's lifecycle hook when an async subagent
task reaches a terminal state, gated on `webhooks.enabled`. The module's signing, retry, and
validation behavior SHALL be unchanged by the wiring.

#### Scenario: Wired delivery signs and retries per configuration

- **WHEN** the lifecycle hook delivers an event to a configured endpoint that returns a 5xx
- **THEN** the request carries a valid `X-Webhook-Signature-256` header and is retried up to the
  configured `maxAttempts` with the configured per-attempt `timeout`