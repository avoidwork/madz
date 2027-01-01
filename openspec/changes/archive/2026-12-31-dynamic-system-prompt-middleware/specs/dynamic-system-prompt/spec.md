# Spec Delta: dynamic-system-prompt

## Purpose

Defines the per-run dynamic system prompt behavior: how additional prompt sections are computed from the validated runtime context and declarative config fragments, appended after the static prompt and memory, cached per-run, and hardened against secrets, PII, prompt injection, and oversized content.

## ADDED Requirements

### Requirement: System prompt rebuilt before each model call

The system SHALL provide a dynamic system prompt middleware that intercepts the system message before every model call and appends the computed dynamic sections to it. The middleware SHALL be built on the agent framework's dynamic system prompt capability (langchain's `dynamicSystemPromptMiddleware`) when available in the installed version.

#### Scenario: Dynamic sections appended per model call

- **WHEN** a model call is dispatched and dynamic sections are available for the run
- **THEN** the system message sent to the model contains the dynamic sections appended to the existing prompt

#### Scenario: Pass-through when no sections

- **WHEN** a model call is dispatched and no dynamic sections are produced (no template, no matching fragments)
- **THEN** the request is forwarded unchanged and the model sees the original system message

### Requirement: Template function receives whitelisted runtime context

The middleware SHALL accept a template function that receives the run's runtime context and returns additional prompt sections (a string, an array of strings, or a promise of either). The template SHALL receive only the whitelisted context keys: `userId`, `sessionId`, `featureFlags`, `model`, and `cwd`. Context keys outside the whitelist SHALL NOT reach the template.

#### Scenario: Template receives context values

- **WHEN** a run is invoked with a context containing `userId` and `featureFlags`
- **THEN** the template is called with those values and its returned sections are appended to the system message

#### Scenario: Async template supported

- **WHEN** the template returns a promise resolving to sections
- **THEN** the middleware awaits it and appends the resolved sections

#### Scenario: Template error degrades gracefully

- **WHEN** the template throws or rejects
- **THEN** the error is logged (without sensitive payload content) and the model call proceeds with no dynamic sections appended

#### Scenario: Empty or missing context

- **WHEN** the run's context is empty or fields are missing
- **THEN** the template is still invoked with the available (possibly undefined) fields and no error occurs

### Requirement: Config-driven prompt fragments

The system SHALL support declarative prompt fragments defined in the `dynamicPrompt` config section. Each fragment SHALL specify a condition (a runtime feature flag name) and prompt text. A fragment's text SHALL be appended when the run's context satisfies the condition (e.g. the named flag is true in `featureFlags`).

#### Scenario: Fragment appended when flag enabled

- **WHEN** a fragment requires feature flag `advancedMode` and the run's context has `featureFlags.advancedMode === true`
- **THEN** the fragment's text is appended to the system message

#### Scenario: Fragment omitted when flag disabled or absent

- **WHEN** a fragment requires a feature flag that is false or absent in the run's context
- **THEN** the fragment's text is not appended

#### Scenario: Invalid fragment rejected by schema

- **WHEN** the `dynamicPrompt` config contains a fragment missing required fields or with wrong types
- **THEN** config validation fails with a clear error before the run starts

### Requirement: Deterministic ordering after static prompt and memory

Dynamic sections SHALL be appended AFTER the static base prompt and memory context assembled by the static prompt pipeline. Ordering SHALL be deterministic: config fragments first in config order, then template sections in the template's return order. Given identical inputs, the rebuilt prompt SHALL be byte-identical across builds.

#### Scenario: Sections land after authored content

- **WHEN** dynamic sections are appended
- **THEN** they appear after the static prompt and memory content, not within it

#### Scenario: Byte-stable output

- **WHEN** the same context and config produce dynamic sections twice
- **THEN** the resulting prompt text is identical

### Requirement: Per-run caching of computed sections

The middleware SHALL cache the computed dynamic sections per run, keyed by run identity, so multiple model calls within a single turn do not re-invoke the template or re-evaluate fragments. The cache SHALL be bounded and SHALL NOT persist across runs: a new run with different context SHALL re-evaluate.

#### Scenario: Template invoked once per run

- **WHEN** a single run performs multiple model calls
- **THEN** the template is invoked at most once and all calls see the same appended sections

#### Scenario: New run re-evaluates

- **WHEN** a subsequent run starts with different feature flags
- **THEN** the template and fragments are re-evaluated and the sections reflect the new context

### Requirement: Dynamic sections never contain secrets or PII

Rendered dynamic sections SHALL be validated against secret and PII patterns (API-key-like tokens, bearer tokens, email addresses, SSN-like digit groups). A section matching any pattern SHALL be dropped, and a warning SHALL be logged that does not include the offending content.

#### Scenario: Secret-like section dropped

- **WHEN** a computed section contains an API-key-like token
- **THEN** that section is not appended and a warning is logged without the token

#### Scenario: Clean sections pass

- **WHEN** a computed section contains no secret or PII patterns
- **THEN** the section is appended normally

### Requirement: User-derived data sanitized against prompt injection

User-derived values interpolated into dynamic sections (e.g. `userId`, `cwd`) SHALL be sanitized so instruction-like content in those values cannot override the system prompt.

#### Scenario: Injection attempt neutralized

- **WHEN** a context value contains instruction-like text (e.g. "ignore previous instructions")
- **THEN** the sanitized section does not convey the injected instructions as directives

### Requirement: Oversized sections dropped beyond token budget

Dynamic sections exceeding the configured token budget SHALL be dropped rather than appended, with a warning logged. The model call SHALL proceed with the remaining sections.

#### Scenario: Very large section dropped

- **WHEN** a computed section exceeds the configured maximum size
- **THEN** the section is not appended, a warning is logged, and the model call proceeds with the other sections