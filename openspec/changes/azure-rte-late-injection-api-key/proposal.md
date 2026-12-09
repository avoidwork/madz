# Proposal: azure-rte-late-injection-api-key

## Why

The RTE late-injection spec (`rte-late-injection`) requires that when `RTE_LATE_INJECTION` is set, the system SHALL NOT require a provider credential for authorization — the request is sent bare for the RTE to decorate. The Azure OpenAI provider violates this: `createAzureChatModel` throws unconditionally on a missing `AZURE_OPENAI_API_KEY` (`src/provider/azure.js`), and `createChatModel` dispatches Azure before any flag check, so madz dies at model construction before the RTE can decorate the request (issue #2317).

## What Changes

- `createAzureChatModel` (`src/provider/azure.js`) no longer throws on a missing `AZURE_OPENAI_API_KEY` when `isRteLateInjection()` is true; it substitutes the non-secret placeholder `"rte-late-injection"` so the SDK's credential check passes and the request goes out bare, mirroring the OpenAI placeholder pattern (`src/provider/openai.js`).
- When the flag is unset and no key is present, the existing error message is thrown unchanged.
- Endpoint and deployment-name validation are unchanged — they still throw in both modes (the RTE cannot supply them).
- New unit tests in `tests/unit/provider/azure.test.js` covering the placeholder path, the unchanged throw path, and endpoint validation under late injection.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `azure-openai-provider`: the "Missing API key throws a clear error" scenario of the factory requirement is refined — the throw applies only when RTE late injection is not active; under late injection the factory returns a model with a placeholder key.

## Impact

- **Code:** `src/provider/azure.js` (API-key check only), `tests/unit/provider/azure.test.js` (new test cases).
- **Specs:** delta to `openspec/specs/azure-openai-provider/spec.md`.
- **Dependencies / APIs:** none. The placeholder is a non-secret sentinel; no secrets are stored or logged.
- **Systems:** Azure OpenAI users running with `RTE_LATE_INJECTION=true` can now start madz without `AZURE_OPENAI_API_KEY`.