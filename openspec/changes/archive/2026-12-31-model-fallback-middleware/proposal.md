# Proposal

## Why

When the primary LLM provider suffers an outage (5xx, timeout, rate-limit
exhaustion), the agent stack currently fails the whole turn even after retries
are exhausted. A configured fallback chain lets the orchestrator transparently
continue on an alternate provider/model, turning provider outages into a
degraded-but-working experience instead of a hard failure.

## What Changes

- Add a `fallbackModels` config section: an ordered list of `provider:model`
  strings validated by a new zod schema (`src/config/schemas/fallbackModels.js`)
  and wired into `ConfigSchema` (`src/config/config.js`). Absent/empty means
  the feature is disabled.
- Add a `subAgentsFallbackModels` config section: an optional per-subagent
  override map (subagent name → ordered `provider:model` list). An explicit
  empty list disables fallback for that subagent; an absent key inherits the
  global chain.
- Wire per-subagent fallback middleware into `createSubagentDefinitions()`
  (`src/agent/deepAgents.js`) using the existing
  `createModelFallbackMiddleware` factory. The orchestrator-level wiring in
  `src/agent/deepAgents.js` (fallback after retry middleware) already exists
  and is unchanged.
- Add an integration test mocking a primary provider failure, covering
  transparent fallback, all-fallbacks-exhausted, and fallback-also-fails.
- No breaking changes.

## Capabilities

### New Capabilities

- `model-fallback`: Provider-outage resilience via an ordered fallback chain —
  config schema and validation, error classification (fallback on 5xx/408/429/
  network errors, never on 400/401/403/404), transparent model switching after
  retries are exhausted, telemetry + structured warning on activation, and
  per-subagent chain overrides.

### Modified Capabilities

<!-- None: no existing capability's requirements change. The orchestrator
     middleware wiring already exists on main; this change adds the missing
     config surface and per-subagent overrides under the new capability. -->

## Impact

- `src/config/schemas/fallbackModels.js` (new), `src/config/schemas/index.js`,
  `src/config/config.js` — new config sections.
- `src/agent/deepAgents.js` — per-subagent fallback middleware in
  `createSubagentDefinitions()`.
- `src/provider/modelFallbackMiddleware.js` — consumed as-is (no changes).
- `tests/unit/config/`, `tests/unit/agent/`, `tests/integration/` — new tests.
- Security: fallback models resolve credentials exclusively from
  `config.providers` (env-backed); logs/telemetry carry model names and error
  messages only (no message content, no PII); middleware ordering keeps retry,
  rate-limit, and PII-redaction middlewares ahead of the fallback path.

## Non-goals

- No changes to the retry middleware itself.
- No streaming-resume semantics beyond what the middleware provides.
- No runtime config patching UI or dynamic reload for fallback chains.
- No dashboards or new telemetry exporters.