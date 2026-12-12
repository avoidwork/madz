# slack-tool Specification

## Purpose

TBD - created by archiving change slack-messaging-tool. Update Purpose after archive.

## Requirements

### Requirement: Tool registration and enablement gating
The Slack tool SHALL be registered in the tool registry with `network:outbound` permission and SHALL only be available when `config.slack.enabled` is true. The `enabled` key MUST default to false, so the tool is absent unless explicitly enabled.

#### Scenario: Tool absent by default
- **WHEN** config has no `slack` section or `slack.enabled` is false
- **THEN** the slack tool is not registered and not available to agents

#### Scenario: Tool available when enabled
- **WHEN** `config.slack.enabled` is true and required credentials are present
- **THEN** the slack tool is registered and callable

### Requirement: Mode selection
The tool SHALL operate in one of two modes selected by `config.slack.mode`: `notify` (default) or `conversation`. In `notify` mode the tool SHALL expose only send-side actions. In `conversation` mode it SHALL additionally expose the receive action.

#### Scenario: Default mode is notify
- **WHEN** `config.slack.mode` is unset
- **THEN** the tool operates in notify mode

#### Scenario: Receive rejected in notify mode
- **WHEN** the `receive` action is invoked while mode is `notify`
- **THEN** the tool returns an error explaining that receive requires conversation mode

### Requirement: Send message
The tool SHALL send a message to a Slack channel or DM via the Slack Web API using a bot token from the environment (`SLACK_BOT_TOKEN`). Credentials MUST NOT be read from config files.

#### Scenario: Successful send
- **WHEN** `send` is invoked with a valid channel and non-empty text
- **THEN** the message is posted and the result includes the message timestamp/id

#### Scenario: Missing credentials
- **WHEN** `SLACK_BOT_TOKEN` is not set
- **THEN** the tool returns a clear error naming the missing credential

#### Scenario: Invalid input
- **WHEN** text is empty or the channel is invalid
- **THEN** the tool returns a validation error without calling the Slack API

### Requirement: List channels
The tool SHALL list the channels available to the bot via the Slack Web API.

#### Scenario: Successful list
- **WHEN** `listChannels` is invoked
- **THEN** the result includes channel ids and names

### Requirement: Input validation
All tool inputs SHALL be validated against a Zod schema before any Slack API call.

#### Scenario: Schema rejection
- **WHEN** an input fails schema validation
- **THEN** the tool returns a validation error and makes no outbound request

### Requirement: Module-level config caching
The tool SHALL load configuration once at module scope via the project's cached config loader, consistent with other tools.

#### Scenario: Config read once
- **WHEN** the tool module is loaded
- **THEN** configuration is read once and reused for subsequent calls
