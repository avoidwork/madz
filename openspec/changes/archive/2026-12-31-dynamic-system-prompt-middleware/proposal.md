# Proposal

## Why

The static prompt pipeline (`loadSystemPrompt` in `src/memory/prompts.js`) assembles the system prompt once at agent construction, so guidance that depends on the per-run runtime context — feature-flag-gated instructions, user-scoped context, the active model — has no injection point. Issue #2865 asks for a `dynamicSystemPrompt` middleware that rebuilds the dynamic tail of the system prompt before every model call from the validated runtime context (`contextSchema` in `src/agent/deepAgents.js`) and from declarative config fragments.

## What Changes

- Add `createDynamicSystemPromptMiddleware` in `src/agent/dynamicSystemPromptMiddleware.js`, built on langchain 1.6.11's exported `dynamicSystemPromptMiddleware` (verified present in `node_modules/langchain`), which appends computed sections to the system message via `wrapModelCall` before each model call.
- Support a `template` function option receiving the whitelisted runtime context (`userId`, `sessionId`, `featureFlags`, `model`, `cwd`) and returning additional prompt sections (sync or async).
- Add a `dynamicPrompt` config section (zod schema in `src/config/schemas/dynamicPrompt.js`, wired into `ConfigSchema`) for declarative prompt fragments gated on runtime feature flags (e.g. append X when `featureFlags.advancedMode`).
- Append dynamic sections AFTER the static base prompt and memory context, in deterministic order (config fragments in config order, then template sections in return order).
- Cache computed sections per-run (keyed by run/thread identity, bounded) so multiple model calls within one turn do not recompute.
- Security hardening: reject sections matching secret/PII patterns, sanitize user-derived values against prompt injection, whitelist context keys, drop oversized sections exceeding a token budget.
- Register the middleware in the `createDeepAgent` middleware chain in `src/agent/deepAgents.js`, before the token-budget middleware so injected text is charged.

## Capabilities

### New Capabilities

- `dynamic-system-prompt`: Per-run dynamic system prompt rebuilding — the middleware that intercepts the system message before each model call, the template/fragment inputs, deterministic ordering after the static prompt and memory, per-run caching, and the secret/PII/injection/size safeguards.

### Modified Capabilities

- `config-system`: A new `dynamicPrompt` config section is added to `ConfigSchema` with production-safe defaults (disabled, empty fragment list), validated by a zod schema in `src/config/schemas/`.

## Impact

- **Code:** new `src/agent/dynamicSystemPromptMiddleware.js`, new `src/config/schemas/dynamicPrompt.js`; modified `src/config/config.js`, `src/config/schemas/index.js`, `src/agent/deepAgents.js`.
- **Dependencies:** none new — uses langchain's existing `dynamicSystemPromptMiddleware` export and zod.
- **APIs:** no external API changes; config surface gains `dynamicPrompt`.
- **Tests:** new unit tests under `tests/unit/agent/` and `tests/unit/config/`, one integration test under `tests/integration/`.

## Non-goals

- Changing the static prompt assembly in `src/memory/prompts.js` (it remains the base layer).
- Cross-run caching of dynamic sections (context changes between runs; each run re-evaluates).
- Per-subagent fragment configuration or arbitrary code execution from config.
- Persisting dynamic sections to checkpoints.