# Design

## Context

See proposal.md — Why. The agent's filesystem access flows through a
`CompositeBackend` built in `src/agent/deepAgents.js` (~line 780), which routes
paths to a `LocalShellBackend` core, a context backend, and (optionally) a
`StoreBackend` for `/memories/`. Declarative sandbox permissions
(`src/sandbox/pathResolver.js`) are static glob rules evaluated at tool level;
they cannot express content-aware or stateful policy. The deepagents library
exposes a backend protocol (`read`, `readRaw`, `write`, `edit`, `delete`, plus
listing/search operations) that can be wrapped without modifying the library.

Constraints: Node.js ESM, Zod v4 config validation, Pino logging, `node --test`
testing, oxlint/oxfmt formatting, husky pre-commit (lint + format + tests +
coverage).

## Goals / Non-Goals

**Goals:**
- One interception point for all backend file-content operations, covering every
  composite route (core, context, store).
- Fail-closed evaluation consistent with the existing sandbox philosophy.
- Zero behavioral change when no hooks are configured.

**Non-Goals:**
- No changes to deepagents internals or declarative glob permissions.
- No arbitrary hook code from config (registry names only).
- No net-deduction accounting for quota overwrites — each allowed write's byte
  length is counted; documented semantics.

## Decisions

1. **Wrap at the CompositeBackend layer** (`withPolicyHooks(backend, runner)`
   returns a proxy implementing the same protocol). Alternative: patch each
   sub-backend — rejected because it duplicates interception logic across three
   backends and misses future routes.
2. **Single module `src/agent/policyHooks.js`** exporting the registry
   (`registerPolicyHook`, `getPolicyHook`, `listPolicyHooks`), the runner
   (`createPolicyHookRunner`), the wrapper (`withPolicyHooks`), and the three
   built-ins. Alternative: split across `src/sandbox/` and `src/agent/` —
   rejected because the feature is agent-backend-specific and one module keeps
   the security boundary (registry) in one place.
3. **Hook contract** `{ operation, path, content?, agent? } => { allowed,
   reason? }`, sync or async. `content` present for write-class ops
   (`write`, `edit`), absent for `read`/`readRaw`/`delete`. Alternative:
   streaming content — rejected; hooks are in-process and content is already
   buffered by the backend layer.
4. **Fail-closed on hook error or malformed return** (non-object, or `allowed`
   not boolean): deny with a reason naming the hook, log via Pino. Matches
   `pathResolver.js` behavior for unresolvable paths.
5. **Config validation via Zod enum of registered hook names.** The zod schema
   in `src/config/schemas/sandbox.js` validates `hook` against the registry's
   known names at parse time; unknown names fail config load. Alternative:
   runtime-only validation — rejected; config is data, not code, and early
   failure is safer.
6. **Quota semantics:** cumulative allowed write bytes per runner instance,
   compared against `maxBytes`; a write is denied when
   `used + content.length > maxBytes`. Overwrites are not netted.

## Risks / Trade-offs

- [Wrapper misses protocol methods added by future deepagents versions] →
  Proxy-based wrapper forwards unknown methods unchanged; only the five
  content operations are intercepted.
- [Hooks add latency to every write] → hooks are local functions; default
  config is empty and the runner short-circuits to a pass-through check.
- [Quota state is per-process, not persisted] → documented; a restart resets
  the budget. Persistence is out of scope.
- [Audit hook could leak secrets if it logged content] → audit hook logs
  operation, path, decision only; enforced by test.