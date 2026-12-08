# Proposal

## Why

The default openai provider throws when `credentials.apiKey` is not configured, blocking local OpenAI-compatible hosts (vLLM, Ollama) that do not require an API key. The zod schema already declares apiKey optional — only the runtime factory blocks it.

## What Changes

- `createChatModel` in `src/provider/openai.js` no longer throws when apiKey is absent for the default openai provider type; it constructs the model with a non-secret placeholder apiKey instead.
- The ProviderConfig JSDoc marks `credentials.apiKey` optional.
- Unit tests updated: the "still throws when apiKey is absent" case is inverted; new cases cover empty-string apiKey and absent credentials.

## Capabilities

### New Capabilities

- `openai-provider-credentials`: How the default openai provider handles the presence or absence of `credentials.apiKey`, including local-host support without a key.

### Modified Capabilities

(none)

## Impact

- `src/provider/openai.js` — credential branch in createChatModel.
- `tests/unit/provider/openai.test.js` — updated and new test cases.
- No config schema changes (apiKey already optional in zod).
- RTE late-injection, Copilot, Azure, and Bedrock paths untouched.

## Non-goals

- No changes to other providers' credential handling.
- No changes to RTE late-injection behavior.
- No config schema changes.