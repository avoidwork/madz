# Design

## Context

See proposal.md - Why. `validateEndpoint()` is duplicated across browser.js, conversation.js, and tasks.js. `src/tools/poppy/common.js` is the established shared home for poppy helpers.

## Goals / Non-Goals

**Goals:** Move `validateEndpoint` into `common.js`; have the three modules import it; preserve exact semantics.

**Non-Goals:** No behavior change. No weakening of the SSRF guard.

## Decisions

**Decision 1: Add `validateEndpoint` to `common.js`.** It returns `{ok: false, error: "endpoint is required"}` for a falsy endpoint and otherwise delegates to `validateUrl(endpoint)` (imported from `./discovery.js`). This preserves the SSRF/non-private check.

**Decision 2: Update the three call sites.** browser.js, conversation.js, and tasks.js import `validateEndpoint` from `./common.js` and remove their local copies.

**Alternatives considered:**
- Inlining the check at each call site — rejected: three identical copies is exactly what the DRY rule forbids.

## Risks / Trade-offs

- [SSRF guard weakened] → The shared helper delegates to `validateUrl` exactly as before; existing browser/conversation/tasks tests must pass unchanged.

## Migration Plan

Pure refactor, no migration. Rollback = revert the PR.

## Open Questions

None.
