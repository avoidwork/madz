# webhook-lifecycle-hook Specification

## Purpose

Defines how the orchestrator wires webhook delivery into the subagent lifecycle: observing async
subagent task notifications, mapping their terminal statuses to webhook events, selecting
subscribed endpoints, gating on configuration, and isolating delivery failures from agent runs.

## Requirements

### Requirement: Subagent lifecycle events trigger webhook delivery

The system SHALL observe async subagent task notifications reaching the orchestrator and, for each
new terminal outcome, invoke webhook delivery for the configured endpoints. Task statuses SHALL be
mapped to webhook events as follows: `success` → `completed`; `error`, `timeout`, and `cancelled` →
`failed`; `waiting` → `waiting`.

#### Scenario: Completed async task fires a completed event

- **WHEN** an async subagent task notification with status `success` reaches the orchestrator
- **THEN** webhook delivery is invoked with event `completed`, carrying the task id, run id, and
  agent name from the notification

#### Scenario: Failed async task fires a failed event

- **WHEN** an async subagent task notification carries status `error`, `timeout`, or `cancelled`
- **THEN** webhook delivery is invoked with event `failed`

#### Scenario: Waiting async task fires a waiting event

- **WHEN** an async subagent task notification carries status `waiting`
- **THEN** webhook delivery is invoked with event `waiting`

### Requirement: Delivery is gated on the enabled toggle

Webhook delivery SHALL occur only when `webhooks.enabled` is `true`. When the toggle is `false` or
absent, the system SHALL NOT perform any webhook network activity, and the notification path SHALL
behave exactly as before this capability existed.

#### Scenario: Disabled toggle performs no delivery

- **WHEN** `webhooks.enabled` is `false` and an async subagent task notification arrives
- **THEN** no webhook request is made and the agent run is unaffected

### Requirement: Endpoint selection follows subscriptions

For each event, the system SHALL deliver only to endpoints whose `events` array contains the event
type or `"*"`. Endpoints not subscribed to the event SHALL NOT receive the payload.

#### Scenario: Non-subscribed endpoint receives nothing

- **WHEN** an endpoint subscribes to `["failed"]` and a `completed` event fires
- **THEN** that endpoint receives no request

### Requirement: Each outcome is delivered at most once

The system SHALL deduplicate deliveries per (task id, run id, event) within the process so that the
same notification observed more than once (across hooks or turns) fires delivery a single time.

#### Scenario: Repeated observation does not re-deliver

- **WHEN** the same task notification is observed twice in one process
- **THEN** webhook delivery for that outcome is invoked exactly once

### Requirement: Delivery failures never affect the agent run

Webhook delivery SHALL be fire-and-forget from the agent run's perspective: a delivery error,
timeout, or rejection SHALL be logged and SHALL NOT fail, block, or alter the model call or agent
run that observed the notification.

#### Scenario: Failing endpoint does not break the run

- **WHEN** a configured endpoint is unreachable during delivery
- **THEN** the failure is logged and the agent run continues normally

### Requirement: Malformed notifications are skipped

A notification whose payload is missing required fields (task id or status) or is not an object
SHALL be skipped with a log entry and SHALL NOT throw or block delivery of other notifications.

#### Scenario: Malformed notification is ignored

- **WHEN** a message carries async-subagent notification metadata without a task id or status
- **THEN** no delivery is attempted for it, the skip is logged, and processing continues

### Requirement: Endpoint validation runs at startup

The system SHALL validate configured webhook endpoint URLs against the outbound URL allowlist at
orchestrator startup, logging rejected endpoint names (with URLs redacted) before any run begins.
Validation SHALL NOT throw: one bad endpoint SHALL NOT prevent startup.

#### Scenario: Bad endpoint is logged at startup

- **WHEN** a configured endpoint URL fails the outbound URL allowlist check at startup
- **THEN** the rejection is logged with the URL redacted and startup completes normally

### Requirement: Delivery enforces the outbound URL allowlist

The system SHALL pass the configured outbound URL allowlist into webhook delivery so every endpoint
URL is validated against it at delivery time, in addition to startup validation.

#### Scenario: Disallowed URL is skipped at delivery

- **WHEN** an endpoint URL is not on the outbound URL allowlist at delivery time
- **THEN** the endpoint is skipped with a log entry and no request is made
