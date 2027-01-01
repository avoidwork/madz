# web-frontend-example Specification

## Purpose

Defines the `madz-web` example app and documentation that demonstrate `@langchain/react` `useStream` integration for third-party frontend developers, including the security guidance required when consuming agent streams in a browser.

## Requirements

### Requirement: Example code contains no secrets

The example and adapter code SHALL NOT contain hardcoded credentials, tokens, or other secrets.

#### Scenario: Secret scan passes

- **WHEN** the example and adapter sources are scanned for credential patterns
- **THEN** no hardcoded secrets are found

### Requirement: Reference documentation contains no secrets

The reference documentation and adapter code SHALL NOT contain hardcoded credentials, tokens, or other secrets.

#### Scenario: Secret scan passes

- **WHEN** the reference documentation and adapter sources are scanned for credential patterns
- **THEN** no hardcoded secrets are found
