# Design

## Context

See proposal.md — Why. The `confluence` tool (`src/tools/confluence/index.js`)
dispatches on an `action` enum through `buildRequest()`, which is mode-aware
(`cloud` → `/wiki/api/v2`, `dc` → `/rest/api`). The input schema is `.strict()`,
so any new action or field must be added to the enum/schema explicitly. Auth is
attached server-side from config; the model never supplies a token.

## Goals / Non-Goals

**Goals:**
- Expose per-page version history through the existing action-dispatch pattern.
- Allow `expand` passthrough on `get` and `search` without changing default behavior.

**Non-Goals:**
- No client-side filtering/aggregation of versions.
- No new config keys; no changes to the generic `api` tool.

## Decisions

1. **Action name: `history`.** The issue offered `history` or `versions`; `history`
   reads better against the existing noun-style actions (`labels`, `attachments`)
   and matches the Cloud v1 terminology (`/history`). Alternative `versions` was
   rejected as it collides conceptually with the `version` input field used by
   `update`.

2. **Per-mode endpoints.** `dc` mode uses `GET /rest/experimental/content/{id}/version`
   (the endpoint the issue probed and confirmed to exist behind auth). `cloud` mode
   uses `GET /wiki/api/v2/pages/{id}/versions`, the current v2 versions endpoint.
   The v1 Cloud history endpoint (`/rest/api/content/{id}/history`) is legacy and
   deliberately not used.

3. **Pass-through response.** The version list is returned as the server provides
   it (results with `number`, `by`/author, `when`, `message`), matching how every
   other action returns raw server data. No normalization layer — the two servers
   shape version objects differently and normalizing would hide real differences.

4. **`expand` as a plain string field.** A single optional `expand` string on the
   input schema, appended to the query on `get` and `search`. In `dc` mode `get`
   currently hardcodes `expand=body.storage`; when the caller supplies `expand`,
   the caller's value wins (documented in the description) — the caller asked for
   specific expansions. Alternative — merging with the default — was rejected as
   surprising and hard to reason about.

5. **Pagination reuses `limit`/`start`.** Both fields already exist on the schema
   for `search`/`pages`; `history` reuses them rather than adding new fields.

## Risks / Trade-offs

- The experimental DC endpoint (`/rest/experimental/...`) could change or be
  removed by Atlassian → the error mapping already surfaces non-2xx responses
  structurally, so a breakage is loud, not silent.
- Cloud v2 versions endpoint availability depends on server version → same
  structural error surfacing; the action degrades to a clear 404/400.
- `expand` passthrough is unvalidated free text → it is a query parameter on a
  single configured host; injection risk is nil beyond what CQL already allows,
  and the URL is built with `encodeURIComponent` for the id path segment.