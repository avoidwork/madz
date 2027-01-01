# Design: dynamic-system-prompt-middleware

## Context

See proposal.md — Why. The madz agent middleware chain uses langchain's `createMiddleware` factory. Existing middlewares (modelRetry, toolRetry, skillsMiddleware) establish the pattern: a factory function returns a middleware object with `wrapModelCall` or `beforeModel` hooks.

## Goals / Non-Goals

**Goals:**
- Ship a self-contained middleware module that can be integrated into the orchestrator later
- Provide input-declared caching to avoid unnecessary token cost on every model call
- Enforce strict validation so invalid prompts never reach the model

**Non-Goals:**
- Deep equality comparison (shallow `===` is the contract)
- Integration into `deepAgents.js` (separate PR)
- Cross-instance cache sharing

## Decisions

### D1: Shallow equality on declared inputs

**Choice:** Compare each declared input key with `===` between consecutive calls.

**Rationale:** Deep comparison is O(n) on the state tree and fragile under mutation. Declared inputs should be stable references (strings, numbers, or arrays that are replaced, not mutated). This matches the issue's requirement that "inputs being declared, not inferred."

**Alternative:** JSON serialization comparison. Rejected: expensive, breaks on circular references, and masks mutation bugs.

### D2: Validation before caching

**Choice:** Validate the builder's return value before storing it in the cache.

**Rationale:** An invalid prompt (empty, non-string) must never be cached, so the next call retries the builder. This aligns with R5 (error propagation without caching).

### D3: Module location at `src/agent/middleware/dynamicSystemPrompt.js`

**Choice:** Place alongside existing middleware modules (modelRetry.js, toolRetry.js).

**Rationale:** Consistent with the project's middleware organization. The `src/agent/middleware/` directory is the established location for agent-level middlewares.

### D4: Use langchain's `createMiddleware` directly rather than wrapping `dynamicSystemPromptMiddleware`

**Choice:** Implement `wrapModelCall` directly using `createMiddleware`, following the same pattern as the library's `dynamicSystemPromptMiddleware` but adding caching and validation.

**Rationale:** The library version has no caching and minimal validation. Wrapping it would add indirection without benefit. Direct implementation is cleaner and gives full control over the cache lifecycle.

## Risks / Trade-offs

- **[Shallow equality misses nested mutations]** → Document that declared inputs must be top-level state keys with stable references. If a caller mutates a nested object in place, the cache will not invalidate. This is an intentional trade-off for performance.
- **[Cache memory]** → Each instance holds one string (the last rendered prompt) and one fingerprint object. Negligible memory cost.
- **[Builder side effects]** → The middleware cannot prevent a builder from mutating state. The JSDoc contract states the builder must be pure. Enforcement is the caller's responsibility.