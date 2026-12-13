# Design

## Context

See proposal.md - Why. `validateEndpoint()` is duplicated identically in browser.js, conversation.js, and tasks.js. `src/tools/poppy/common.js` already hosts shared poppy helpers (`FETCH_TIMEOUT`, `fetchJson`). `validateUrl` lives in `discovery.js` and is the SSRF guard (HTTPS/non-private enforcement).

## Goals / Non-Goals

**Goals:**
- Single source of truth for `validateEndpoint` in `common.js`.
- Preserve exact validation semantics (falsy → `{ ok: false, error: "endpoint is required" }`, else delegate to `validateUrl`).
- Add unit coverage for the shared helper.

**Non-Goals:**
- No change to `validateUrl` behavior or the SSRF guard.
- No change to any other poppy module.

## Decisions

- **Placement in `common.js`:** It is the established shared module for poppy helpers; `fetchJson` already lives there. Alternative (a new `validate.js`) rejected — YAGNI, `common.js` is the natural home.
- **Export as async function:** Preserves the existing call-site contract (`await validateEndpoint(...)`), so no call-site changes beyond the import.
- **`validateUrl` import in `common.js`:** `common.js` imports `validateUrl` from `./discovery.js`. `tasks.js` retains its own `validateUrl` import because it still uses it directly for `entry.url` validation (line 193).
- **`skip_specs: true`:** Pure refactor with no behavior change; no spec-level requirement changes, so no delta spec is warranted.

## Risks / Trade-offs

- [Weakening SSRF guard] → The delegation to `validateUrl` is copied verbatim; tests assert private/loopback URLs are still rejected.
- [tasks.js losing `validateUrl` import] → Verified tasks.js still uses `validateUrl` directly; import retained.
