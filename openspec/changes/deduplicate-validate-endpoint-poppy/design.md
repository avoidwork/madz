# Design

## Context

See proposal.md - Why. `validateEndpoint()` is duplicated verbatim in `src/tools/poppy/browser.js`, `conversation.js`, and `tasks.js`. Each is an async function that returns `{ ok: false, error: "endpoint is required" }` for a falsy endpoint and otherwise delegates to `validateUrl(endpoint)` from `./discovery.js`. `src/tools/poppy/common.js` already hosts shared poppy helpers (`FETCH_TIMEOUT`, `fetchJson`).

## Goals / Non-Goals

**Goals:**
- Consolidate the single source of truth for `validateEndpoint` into `common.js`.
- Preserve exact runtime semantics (including the SSRF-relevant HTTPS/non-private delegation to `validateUrl`).
- Add unit coverage for the shared helper.

**Non-Goals:**
- No change to `validateUrl`, `fetchJson`, or the browser/conversation/tasks tool behavior.
- No new spec-level capability (pure refactor; `skip_specs: true`).

## Decisions

- **Move the helper to `common.js` as an exported async function.** `common.js` is the established shared home for poppy helpers, and `validateEndpoint` is a pure wrapper used across the tool family. Alternative (inlining the check at each call site) was rejected in the issue — three identical copies is exactly what DRY forbids.
- **Keep the exact signature and semantics.** The function remains `async` and returns `{ ok: false, error: "endpoint is required" }` for falsy input, delegating to `validateUrl(endpoint)` otherwise. This preserves the SSRF guard per AGENTS.md 1.2.
- **Import `validateUrl` inside `common.js` from `./discovery.js`.** `common.js` does not currently import it; adding the import is required for the delegation.
- **Remove now-unused `validateUrl` imports at call sites.** After the refactor, browser.js/conversation.js/tasks.js no longer reference `validateUrl` directly, so those imports are removed to avoid dead code.

## Risks / Trade-offs

- [Accidentally weakening the SSRF guard] → Keep the delegation to `validateUrl` exactly as-is; do not inline or alter the check.
- [Leaving dead imports] → Audit each of the three modules after removing local definitions and drop any now-unused `validateUrl` import.
- [Behavior drift in tests] → Add unit tests for the shared helper and rely on existing browser/conversation/tasks tests passing unchanged.

## Migration Plan

No deployment or rollback concerns — pure source refactor. The change ships with the PR and is verified by the existing test suite.

## Open Questions

None.
