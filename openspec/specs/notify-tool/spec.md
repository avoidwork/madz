# notify-tool Specification

## Purpose

Delivers one-way push notifications to operator-configured webhook endpoints, so scheduled jobs and long-running work can proactively reach out without any inbound messaging capability.

## Requirements

### Requirement: Tool registration and enablement gating

The notify tool SHALL be registered in the tool registry with `network:outbound` permission and SHALL only be available when `config.notify.enabled` is true. The `enabled` key MUST default to false, so the tool is absent unless explicitly enabled.

#### Scenario: Tool absent by default

- **WHEN** config has no `notify` section or `notify.enabled` is false
- **THEN** the notify tool is not registered and not available to agents

#### Scenario: Tool available when enabled

- **WHEN** `config.notify.enabled` is true and `network:outbound` is granted
- **THEN** the notify tool is registered and callable

#### Scenario: Tool withheld without permission

- **WHEN** `config.notify.enabled` is true but `network:outbound` is not granted
- **THEN** the notify tool is not registered

### Requirement: Reachable from the orchestrator

The notify tool SHALL be included in the orchestrator's tool list, so that scheduled jobs — which execute as orchestrator turns — can deliver notifications.

#### Scenario: Cron-driven job can notify

- **WHEN** a scheduled job runs as an orchestrator turn and invokes notify
- **THEN** the tool is available to that turn

### Requirement: Endpoints are resolved from configuration

The tool SHALL resolve the destination endpoint from `config.notify.channels` by channel name. The tool input schema SHALL NOT accept a URL, and no field of the tool schema SHALL carry an endpoint or credential.

#### Scenario: Channel resolved by name

- **WHEN** notify is invoked with a channel name present in config
- **THEN** the message is posted to that channel's configured endpoint

#### Scenario: Unknown channel is rejected

- **WHEN** notify is invoked with a channel name absent from config
- **THEN** the tool returns an error and makes no outbound request

#### Scenario: Schema has no URL field

- **WHEN** the tool input schema is inspected
- **THEN** it contains no field for a URL, endpoint, token, or chat identifier

### Requirement: Provider request shapes

The tool SHALL post to each supported provider using that provider's documented request shape: Slack and Discord webhooks receive a JSON body carrying the message text; the Telegram bot API receives a message text and chat identifier against the bot's send-message endpoint.

#### Scenario: Slack webhook delivery

- **WHEN** a channel of type `slack` is notified
- **THEN** a JSON body carrying the message text is posted to the configured webhook URL

#### Scenario: Discord webhook delivery

- **WHEN** a channel of type `discord` is notified
- **THEN** a JSON body carrying the message text is posted to the configured webhook URL

#### Scenario: Telegram delivery

- **WHEN** a channel of type `telegram` is notified
- **THEN** the message text and the configured chat identifier are posted to that bot's send-message endpoint

#### Scenario: Unsupported provider type

- **WHEN** a channel entry declares a type outside the supported set
- **THEN** the entry is rejected at configuration time and is not usable

### Requirement: Outbound calls are bounded by a timeout

Every outbound notification request SHALL be bounded by a timeout drawn from configuration. A request that exceeds the timeout SHALL terminate rather than hang.

#### Scenario: Request exceeds timeout

- **WHEN** a provider does not respond within the configured timeout
- **THEN** the tool returns an error and the request is aborted

#### Scenario: Timeout defaults when unset

- **WHEN** a channel entry omits a timeout
- **THEN** the configured default timeout applies

### Requirement: Result contract

The tool SHALL report success and failure through a structured result: a success result for a delivered message, and an error result carrying a legible message for any failure.

#### Scenario: Successful delivery

- **WHEN** the provider accepts the message
- **THEN** the result indicates success

#### Scenario: Provider rejects the message

- **WHEN** the provider returns a client or server error
- **THEN** the result indicates failure with an error message identifying the condition

#### Scenario: Rate limited

- **WHEN** the provider returns a rate-limit response
- **THEN** the result indicates failure with an error identifying the rate limit, and the tool does not retry

### Requirement: Configured URLs are validated at load time

Each configured channel URL SHALL be validated against the outbound URL policy when configuration is loaded. URLs using schemes other than HTTP or HTTPS SHALL be rejected. A rejected entry SHALL disable only that channel and SHALL NOT prevent the remaining configuration from loading.

#### Scenario: Non-HTTP scheme rejected

- **WHEN** a channel is configured with a `file://` URL
- **THEN** that channel is rejected and reported, and cannot be used

#### Scenario: One bad channel does not block the rest

- **WHEN** one channel has an invalid URL and another is valid
- **THEN** configuration loads successfully and the valid channel is usable

#### Scenario: Credential-bearing URL is not logged

- **WHEN** a Telegram channel URL is rejected
- **THEN** the log entry does not include the raw URL, because the bot token is embedded in its path

### Requirement: Input validation

All tool inputs SHALL be validated against a Zod schema before any outbound request. Empty and oversized messages SHALL be rejected by the schema.

#### Scenario: Empty message rejected

- **WHEN** notify is invoked with an empty message
- **THEN** the tool returns a validation error and makes no outbound request

#### Scenario: Oversized message rejected

- **WHEN** notify is invoked with a message exceeding the schema limit
- **THEN** the tool returns a validation error and makes no outbound request

### Requirement: No inbound capability

The notify tool SHALL NOT provide any means of receiving messages. It SHALL NOT maintain an inbox, subscribe to a transport, or expose a receive action.

#### Scenario: No receive action

- **WHEN** the tool input schema is inspected
- **THEN** it exposes no action or field for receiving or reading messages

### Requirement: Credentials are never read from config files

Channel credentials SHALL be supplied through environment variables. Storing a credential in the configuration file SHALL NOT be required for the tool to function.

#### Scenario: Credential supplied by environment

- **WHEN** a channel's credential is provided via an environment variable
- **THEN** the tool can deliver to that channel without the credential appearing in the configuration file
