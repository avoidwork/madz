# web-frontend-example Specification

## Purpose

Defines the `madz-web` example app and documentation that demonstrate `@langchain/react` `useStream` integration for third-party frontend developers, including the security guidance required when consuming agent streams in a browser.

## Requirements

### Requirement: Example demonstrates useStream integration

The repository SHALL contain a `madz-web` example that demonstrates consuming a madz agent stream with the `useStream` hook: rendering streamed messages, reading `stream.subagents` for subagent discovery, and reading `stream.values` for custom state projections (todos, subagent status).

#### Scenario: Example wires all three channels

- **WHEN** a developer reads the example's hook usage
- **THEN** it shows message rendering, subagent discovery via `stream.subagents`, and custom state via `stream.values`, each tied to the adapter's documented shapes

#### Scenario: Example declares its dependencies

- **WHEN** a developer inspects the example's package manifest or README
- **THEN** it declares `@langchain/react` v2.0+ and `@langchain/langgraph-sdk` as the example's own dependencies, and the core package's dependencies are unchanged

### Requirement: Integration documentation covers setup and security

The example's documentation SHALL provide a step-by-step integration guide for third-party frontend developers, including a security section covering CORS configuration, the absence of credentials in stream payloads, and XSS prevention in rendered content.

#### Scenario: Documentation covers the five required points

- **WHEN** a developer follows the example README
- **THEN** it covers setup, hook usage, subagent discovery, custom state projections, and the security considerations (CORS, no credentials in stream payloads, XSS prevention)

### Requirement: Example code contains no secrets

The example and adapter code SHALL NOT contain hardcoded credentials, tokens, or other secrets.

#### Scenario: Secret scan passes

- **WHEN** the example and adapter sources are scanned for credential patterns
- **THEN** no hardcoded secrets are found
