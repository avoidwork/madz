# web-frontend-example Specification

## Purpose

Defines the documentation that demonstrates `@langchain/react` `useStream` integration for third-party frontend developers, including the security guidance required when consuming agent streams in a browser.

## REMOVED Requirements

### Requirement: Example demonstrates useStream integration

**Reason:** The `madz-web/` example app is documentation-grade code that is not built or run by CI; a non-functional component does not belong at the repository root. The reference content moves into `docs/REFERENCE_USESTREAM.md`.

**Migration:** Developers read the useStream hook reference (component source, integration guide, and security guidance) at `docs/REFERENCE_USESTREAM.md` instead of the `madz-web/` directory. The documented hook contract (messages, `stream.subagents`, `stream.values`) is unchanged.

### Requirement: Integration documentation covers setup and security

**Reason:** The integration guide and security section move with the example from `madz-web/README.md` into `docs/REFERENCE_USESTREAM.md`; the standalone example README no longer exists.

**Migration:** The five required documentation points (setup, hook usage, subagent discovery, custom state projections, and the security considerations — CORS, no credentials in stream payloads, XSS prevention) are covered in `docs/REFERENCE_USESTREAM.md`.

## ADDED Requirements

### Requirement: Reference documentation contains no secrets

The reference documentation and adapter code SHALL NOT contain hardcoded credentials, tokens, or other secrets.

#### Scenario: Secret scan passes

- **WHEN** the reference documentation and adapter sources are scanned for credential patterns
- **THEN** no hardcoded secrets are found