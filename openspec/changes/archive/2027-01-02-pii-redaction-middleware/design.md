# Design

## Context

The `langchain` package exports `piiMiddleware(piiType, options?)` which returns an `AgentMiddleware`. It accepts built-in types (`email`, `credit_card`, `ip`, `mac_address`, `url`) or custom strings with a `detector` option (regex string or function). Options include `strategy`, `applyToInput`, `applyToOutput`, `applyToToolResults`.

madz registers conditional middleware in `createDeepAgentsOrchestrator()` (`src/agent/deepAgents.js`) following a pattern: build the middleware instance conditionally, then spread it into the middleware array with `...(mw ? [mw] : [])`.

## Goals / Non-Goals

**Goals:**
- Config-driven PII redaction via `agent.pii` section
- One middleware per detector, registered when enabled
- Graceful skip of invalid detectors (warn, don't crash)
- Zero behavior change when disabled

**Non-Goals:**
- Per-tool PII policy
- Redaction in telemetry/logging (already handled by `src/telemetry/redaction.js`)
- Defaulting to enabled

## Decisions

1. **Config schema on `AgentSchema`.** Add `pii: PiiSchema` with `enabled: z.boolean().default(false)` and `detectors: z.array(PiiDetectorSchema).default([])`. Rationale: follows the existing pattern (resilience, callLimits are also on config).

2. **Middleware registration in `createDeepAgentsOrchestrator()`.** Build PII middlewares from config, validate detectors, skip invalid ones with a warning. Rationale: consistent with how call-limit and retry middlewares are registered.

3. **Position: before call-limit middlewares.** PII redaction must happen before token counting (which is innermost). Placing it after summarization but before call-limits ensures redacted content is what gets counted.

4. **Default options: `applyToInput: true, applyToToolResults: true, applyToOutput: false`.** Rationale: the issue's motivation is tool results leaking PII; user input is also scrubbed; AI output is not (it's generated, not sourced from the user's data).

## Risks / Trade-offs

- **Redaction changes model output** → Opt-in only; documented as best-effort.
- **Hash reversibility** → The langchain library's `hash` strategy uses a keyed construction internally.
- **Performance** → Regex matching on every message is O(n) per detector; acceptable for the expected detector count (2-5).