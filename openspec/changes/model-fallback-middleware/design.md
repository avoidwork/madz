# Design: model-fallback-middleware

## Context

The runtime fallback middleware (`src/provider/modelFallbackMiddleware.js`)
and its unit tests already exist on main, and the orchestrator wiring in
`src/agent/deepAgents.js` constructs it from `config.fallbackModels` and
places it in the middleware stack before `copilotRetryMiddleware` (registered
last = innermost, so retries exhaust before fallback activates). What is
missing is the config surface: `config.fallbackModels` has no zod schema and
is not part of `ConfigSchema`, so validation silently drops it. Per-subagent
overrides do not exist at all.

## Decisions

### 1. Reuse the existing middleware, not langchain's

The installed langchain version does export `modelFallbackMiddleware`, but it
accepts only static model strings/instances, offers no telemetry hook, no
per-provider credential resolution from madz config, and no error
classification (it falls back on every error, including 400s). The existing
`createModelFallbackMiddleware` satisfies every requirement and is already
tested. Decision: reuse it; no new middleware implementation.

### 2. Config schema: one file per section

Follow the established pattern (`src/config/schemas/<section>.js`, exported
through `src/config/schemas/index.js`, merged into `ConfigSchema` in
`src/config/config.js`):

- `src/config/schemas/fallbackModels.js` exports `FallbackModelsSchema`:
  `z.array(FallbackModelSpecSchema).default([])` where
  `FallbackModelSpecSchema = z.string().regex(/^[^:\s]+:.+$/)` — non-empty
  provider segment (no colon, no whitespace), first colon is the separator,
  non-empty model remainder (model may itself contain colons).
- `src/config/schemas/subAgentsFallbackModels.js` exports
  `SubAgentsFallbackModelsSchema`: `z.record(z.string(),
  FallbackModelsSchema).default({})` — keyed by subagent name, each value a
  validated ordered list. An explicit `[]` means "disable for this subagent";
  an absent key means "inherit".

`ConfigSchema` gains `fallbackModels: FallbackModelsSchema` and
`subAgentsFallbackModels: SubAgentsFallbackModelsSchema`. The loader picks
both up automatically via the schema-driven env reverse-map
(`FALLBACK_MODELS`, `SUB_AGENTS_FALLBACK_MODELS`).

### 3. Per-subagent wiring via composition

deepagents does not propagate the orchestrator's custom middleware to inline
subagents (documented in `createSubagentDefinitions`). Therefore per-subagent
chains attach a fresh `createModelFallbackMiddleware` instance to each
subagent's own `middleware` array inside `createSubagentDefinitions()`:

- Override present and non-empty → append a fallback middleware built from
  the override chain (same factory, same `createInstrumentedChatModel`
  factory, same `onFallback` telemetry/log callback).
- Override present and empty → no middleware (explicit disable).
- Key absent → no per-subagent middleware; the subagent inherits the
  orchestrator's global behavior.

### 4. Middleware ordering

Orchestrator stack (unchanged): `... piiRedaction, summarization,
modelFallback, copilotRetry, tokenBudget, callLimits, contextCalibration`.
Retry is innermost, so fallback only sees the error after retries are
exhausted. PII redaction and rate limiting sit outside the fallback path, so
fallback calls cannot bypass them. Per-subagent fallback middleware is
appended after the subagent's existing filesystem/skills middleware.

### 5. Error classification (existing, verified)

`shouldFallback()` triggers on 408/429/500/502/503/504 and network error
codes; never on 400/401/403/404 or AbortError. Unknown errors without status
fall back (provider unreachable is the common case).

## Risks / Trade-offs

- Regex validation rejects whitespace inside the provider segment; model
  segments may contain colons (only the first colon splits). Documented in
  the schema JSDoc.
- Per-subagent middleware instances duplicate the lazy model cache per
  subagent; acceptable — models are created on first use only.
- `subAgentsFallbackModels` overrides do not apply to async (remote)
  subagents, which run on their own servers and must not carry middleware.

## Migration

None. Both sections default to disabled/empty; existing configs are
unaffected.