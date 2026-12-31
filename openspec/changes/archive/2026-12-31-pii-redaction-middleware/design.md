# Design

## Context

See proposal.md — Why. Current state: the orchestrator middleware array lives in `src/agent/deepAgents.js` (filesystem, code interpreter, skills, summarization, copilot retry, token budget, call limits, context calibration). Config schemas are Zod v4 objects in `src/config/schemas/`, composed in `src/config/config.js` (`agent: AgentSchema.default({})`). The installed `langchain` package exports `piiMiddleware(piiType, { strategy, detector, applyToInput, applyToOutput, applyToToolResults })` with built-in detectors for `email`, `credit_card`, `ip`, `mac_address`, `url`, plus regex-string/function custom detectors. Its `beforeModel` hook rewrites only `HumanMessage` and `ToolMessage` content — system prompts are untouched.

## Goals / Non-Goals

**Goals:**
- Zero behavior change when `agent.pii` is absent or disabled.
- Testable middleware construction isolated from full agent assembly.
- Fail-safe: bad detector config degrades to a warning, never a crash.

**Non-Goals:**
- AI output redaction (`applyToOutput`), telemetry redaction changes, provider-layer changes, new dependencies, a built-in phone detector.

## Decisions

1. **Use the SDK's `piiMiddleware` rather than custom regex middleware.** It is maintained, integrates with the middleware stack, and its `applyToToolResults` covers the primary leak vector (tool results). Alternative (custom middleware) rejected in the issue for the same reasons.
2. **Schema shape: `detectors: [{ type, strategy, pattern? }]`.** The issue proposed a `phone` detector, but the installed langchain has no phone detector — defaults are `email`/`redact` + `credit_card`/`mask`, and the optional `pattern` regex string covers phone and any domain-specific PII via the SDK's regex detector. This is strictly more capable than hardcoding types.
3. **Exported builder `buildPiiMiddlewares(piiConfig)` in `src/agent/deepAgents.js`.** Returns `[]` when disabled; validates each detector against the SDK's built-in set (`email`, `credit_card`, `ip`, `mac_address`, `url`) — unknown type without `pattern` logs a warning and is skipped (the SDK throws at construction for unknown types). Exported so unit tests exercise it without assembling an agent.
4. **Middleware placement: after skills, before `summarizationMiddleware`.** The issue calls for "after user middleware, before prompt caching." The PII middleware is a stateless `beforeModel` transform, so it composes safely ahead of summarization/token-budget middlewares; placing it before them also means compaction sees already-scrubbed content.
5. **`applyToInput: true`, `applyToToolResults: true`, `applyToOutput` unset (false).** Matches the issue's testing strategy (user messages + tool results) and leaves AI output untouched.
6. **Config docs as a commented block in `config.yaml`** under `agent:`, mirroring the `callLimits` commented-block style. Schema defaults govern; the file documents, it does not activate.

## Risks / Trade-offs

- [Regex false positives scrub legitimate content] → Opt-in default-off; strategies are per-detector so operators can choose `hash` (correlatable) over `redact`; `block` is available for strict environments.
- [Middleware ordering breaks summarization composition] → PII middleware is stateless with no state schema; verified by the existing deepAgents tests plus scoped test run.
- [SDK API drift in `piiMiddleware` options] → Pinned by the existing `package-lock.json`; unit tests assert construction behavior, so a breaking change fails tests, not production.
- [`block` strategy aborts runs mid-conversation] → Documented in config comments; operators choose per detector.

## Migration Plan

No migration: default-off feature. Rollback = revert the branch; no data or config state is created unless an operator enables it.