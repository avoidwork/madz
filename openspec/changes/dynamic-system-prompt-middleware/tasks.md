# Tasks

## 1. Config schema

- [ ] 1.1 Create `src/config/schemas/dynamicPrompt.js` with `DynamicPromptSchema` (zod): `enabled` boolean default false, `maxSectionChars` int default 8000, `fragments` array of `{ when: { featureFlag: string }, text: string }` default empty. Verify: `node -e` import parses valid/invalid fragments correctly.
- [ ] 1.2 Register `dynamicPrompt: DynamicPromptSchema.default({})` in `ConfigSchema` (`src/config/config.js`) and re-export from `src/config/schemas/index.js`. Verify: `loadConfig()` exposes `dynamicPrompt` with defaults; unit test `tests/unit/config/dynamicPrompt.test.js` covers defaults, valid fragments, invalid fragment rejection.

## 2. Middleware

- [ ] 2.1 Create `src/agent/dynamicSystemPromptMiddleware.js` exporting `createDynamicSystemPromptMiddleware(options)`: wraps langchain's `dynamicSystemPromptMiddleware`; computes sections as config fragments (config order, gated on `runtime.context.featureFlags[when.featureFlag]`) then template sections (whitelisted context projection: userId, sessionId, featureFlags, model, cwd); JSDoc on public API. Verify: unit tests for fragment gating, template invocation (sync + async), whitelist projection, pass-through when empty.
- [ ] 2.2 Add per-run caching keyed by run/thread identity with a bounded (64-entry, FIFO) cache so multiple model calls in one run compute sections once and a new run re-evaluates. Verify: unit test asserting template invoked once across multiple model calls in a run and re-invoked for a new run.
- [ ] 2.3 Add security hardening: sanitize user-derived values (userId, cwd — collapse newlines/control chars, length cap), reject sections matching secret/PII patterns (API-key-like tokens, bearer tokens, emails, SSN-like groups) by dropping the section and logging a warning without the content, drop sections exceeding `maxSectionChars` with a warning. Verify: unit tests for injection sanitization, secret/PII drop, oversized-section drop, template error degradation.

## 3. Wiring

- [ ] 3.1 Register the middleware in the `createDeepAgent` middleware array in `src/agent/deepAgents.js` (before summarization/token-budget so injected text is charged), reading `config.dynamicPrompt`. Verify: orchestrator construction test or grep-confirmed registration; app starts (`timeout 10 npm start` does not crash).

## 4. Integration verification

- [ ] 4.1 Add `tests/integration/dynamicSystemPrompt.test.js`: two turns with different context (different featureFlags) against a mocked model verify the model sees different system prompts and caching holds within a turn. Verify: `node --test tests/integration/dynamicSystemPrompt.test.js` passes.
- [ ] 4.2 Run the relevant unit + integration tests and `npm run lint`; fix any failures. Verify: both commands exit 0.

## Workflow follow-up

- Archive this change with spec sync after implementation audit passes.