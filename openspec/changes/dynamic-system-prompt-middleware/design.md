# Design

## Context

See proposal.md — Why. Current state: `loadSystemPrompt` (`src/memory/prompts.js`) assembles the static prompt once at orchestrator construction (`createDeepAgentsOrchestrator` in `src/agent/deepAgents.js`); the per-run context contract already exists (`contextSchema`, deepAgents.js ~line 94: `userId`, `sessionId`, `featureFlags`, `model`, `cwd`); the middleware pattern is established by `createTokenBudgetMiddleware` (`src/provider/tokenBudgetMiddleware.js`). Verified in `node_modules`: langchain 1.6.11 exports `dynamicSystemPromptMiddleware(fn)` — a `createMiddleware` with a `wrapModelCall` hook that calls `fn(state, runtime)` and concats the returned string/SystemMessage onto `request.systemMessage`. deepagents 1.18.0 has no equivalent of its own.

## Goals / Non-Goals

**Goals:**
- Per-run dynamic prompt sections appended before every model call, on top of the untouched static pipeline.
- Declarative, auditable config surface (no code in config).
- Bounded, per-run memoization; deterministic output.
- Defense in depth: whitelist, sanitization, secret/PII rejection, size cap.

**Non-Goals:**
- No changes to `src/memory/prompts.js` static assembly.
- No cross-run caching, no per-subagent fragments, no checkpoint persistence.

## Decisions

1. **Wrap langchain's `dynamicSystemPromptMiddleware` rather than reimplement `wrapModelCall`.** The installed langchain 1.6.11 exports it and its concat semantics (`request.systemMessage.concat(sections)`) are exactly the required "append after static prompt" behavior. Our factory `createDynamicSystemPromptMiddleware(options)` computes the sections string (fragments + template, cached, sanitized) and delegates interception to the library middleware. Alternative: hand-rolled `createMiddleware` — rejected as duplicating shipped, tested code (DRY).

2. **Section computation order: config fragments (config order) → template sections (return order).** Deterministic by construction; no map iteration over `featureFlags` keys that could reorder. Alternative: alphabetical fragment ordering — rejected; config order is what operators write and expect.

3. **Per-run cache keyed by thread/run identity with a size cap.** Key derived from the request's runtime (thread id when available, else a per-invocation counter fallback); value is the computed sections string. A small `Map` capped at 64 entries with FIFO eviction bounds growth; entries are never reused across runs because the key includes run identity. Alternative: TTL LRU (tiny-lru) — rejected as overkill; run identity already scopes correctness.

4. **Whitelist projection before the template sees context.** The factory projects `runtime.context` onto `{ userId, sessionId, featureFlags, model, cwd }` (the `contextSchema` keys) — even if the schema grows, the template surface is fixed. Alternative: pass context through as-is — rejected; the spec requires an explicit whitelist.

5. **Sanitization of user-derived values.** `userId` and `cwd` values are wrapped in a quoted, length-capped literal and stripped of characters that could form directive structure (newlines collapsed, control chars removed). This neutralizes instruction-like content without altering benign values.

6. **Secret/PII validation via pattern list.** Rendered sections are checked against regexes for API-key-like tokens (`sk-...`, long base64/hex runs), bearer tokens, email addresses, and SSN-like digit groups. A match drops the whole section and logs a warning with the section index only — never the content. Alternative: redact in place — rejected; dropping is safer than partially redacting unknown secret shapes.

7. **Size cap in characters, config-driven.** `dynamicPrompt.maxSectionChars` (default 8000, ~2k tokens) — sections over the cap are dropped with a warning. Character-based avoids a tokenizer dependency in the hot path; the token budget middleware downstream still charges the final request.

8. **Config schema shape:** `dynamicPrompt: { enabled: boolean (default false), maxSectionChars: int (default 8000), fragments: [{ when: { featureFlag: string }, text: string }] }`. Registered in `ConfigSchema` (`src/config/config.js`) and re-exported from `src/config/schemas/index.js`. The loader is schema-driven — no `loader.js` change needed; env materialization comes free via the reverse map.

9. **Middleware registration position:** inserted in the `createDeepAgent` middleware array before `summarizationMiddleware`/`tokenBudgetMiddleware` so the appended text is present in the request the token-budget middleware measures (it is registered last/innermost).

## Risks / Trade-offs

- [Character-based size cap under/over-estimates tokens] → Conservative default (8000 chars ≈ 2k tokens); the downstream token budget still enforces the real window.
- [Cache key collision across concurrent runs on one thread] → Key includes thread identity; same-thread runs are sequential by design (single checkpointer thread), and identical context yields identical sections anyway.
- [Secret-pattern false positives drop legitimate sections] → Patterns target high-entropy/structured secrets only; a dropped section logs a warning naming the index so operators can diagnose.
- [langchain removes/renames `dynamicSystemPromptMiddleware` in a future major] → The factory isolates the import in one module; a pin + the unit tests fail loudly on drift.

## Migration Plan

Additive only: default config (`enabled: false`, empty fragments) produces zero dynamic sections, so behavior is unchanged until an operator opts in. Rollback = revert the PR; no data or config migration.