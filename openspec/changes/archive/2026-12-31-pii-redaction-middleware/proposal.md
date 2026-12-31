# Proposal

## Why

AGENTS.md §1.2 requires "Strip PII before logging," and the telemetry layer (`src/telemetry/redaction.js`) satisfies that for logs — but nothing enforces data minimization at the model-call boundary. PII in user messages or tool results (emails, card numbers, addresses) is currently sent to the LLM provider in plaintext. This change closes that gap (OWASP A04:2021, Insecure Design) by redacting PII before inference.

## What Changes

- Add an opt-in `agent.pii` config section to `src/config/schemas/agent.js`: `enabled` (default `false`) and `detectors` (array of `{ type, strategy, pattern? }`, defaulting to email/redact + credit_card/mask). Strategies: `redact`, `mask`, `hash`, `block`.
- Add a `buildPiiMiddlewares` builder in `src/agent/deepAgents.js` that constructs one langchain `piiMiddleware` per configured detector (`applyToInput: true`, `applyToToolResults: true`) and registers them in the orchestrator middleware array before `summarizationMiddleware`. Unknown detector types warn and are skipped — never crash agent construction.
- Document the section with a commented block under `agent:` in `config.yaml`.
- Add unit tests in `tests/unit/agent/pii.test.js`.

No breaking changes: with `agent.pii` absent or `enabled: false` (the default), behavior is byte-identical to today.

## Capabilities

### New Capabilities
- `pii-redaction`: PII detection and redaction at the model-call boundary — configurable detectors, strategies, opt-in enablement, and fail-safe handling of unknown detector types.

### Modified Capabilities
<!-- None: telemetry redaction (logs) is unchanged; this is a complementary boundary. -->

## Impact

- **Code:** `src/config/schemas/agent.js` (schema), `src/agent/deepAgents.js` (builder + middleware array), `config.yaml` (docs), `tests/unit/agent/pii.test.js` (new).
- **Dependencies:** none new — `piiMiddleware` ships with the already-installed `langchain` package.
- **Systems:** orchestrator middleware stack only; subagents inherit the parent stack. Telemetry, provider, and checkpointer layers untouched.

## Non-goals

- Redacting AI output (`applyToOutput`) — out of scope.
- Changing telemetry/log redaction (`src/telemetry/redaction.js`).
- Provider-layer changes (`src/provider/openai.js`) — middleware runs before the model call, ahead of the Copilot interceptor.
- A built-in phone detector — the installed langchain has no phone detector; phone (and any domain-specific PII) is supported via the custom `pattern` regex option.