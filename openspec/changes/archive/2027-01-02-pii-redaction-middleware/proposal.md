# Proposal

## Why

madz sends user messages and tool results to a third-party LLM provider. Tool results can carry PII the user never intended to share. Redaction at the model-call boundary is the last point where madz controls what leaves the machine.

## What Changes

- Add `agent.pii` config section with `enabled` boolean and `detectors` array
- Register `piiMiddleware` from langchain per configured detector when enabled
- Skip detectors with unknown types lacking a `pattern` (warn, don't crash)
- Zero behavior change when disabled or absent

## Capabilities

### New Capabilities
- `pii-redaction`: PII detection and redaction at the model-call boundary

### Modified Capabilities

(none)

## Impact

- `src/config/schemas/agent.js` — new `pii` section
- `src/agent/deepAgents.js` — middleware registration
- `tests/unit/agent/piiRedaction.test.js` — new test file
- No new dependencies (langchain already exports `piiMiddleware`)

## Non-goals

- Redaction in individual tools
- Redaction in the provider factory
- Defaulting to enabled (opt-in only)