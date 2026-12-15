# Proposal

## Why

The `confluence` tool cannot report per-user edit history. CQL has no `lastModifier`
field and `get` returns only the current body, so contribution metrics — pages
authored by a user in a year, pages edited but not authored — cannot be computed.
The version endpoints exist on both Cloud and Data Center servers; the tool simply
does not reach them.

## What Changes

- Add a `history` action to the `confluence` tool taking `id`, `limit`, `start`.
  - `dc` mode: `GET /rest/experimental/content/{id}/version`.
  - `cloud` mode: `GET /wiki/api/v2/pages/{id}/versions`.
  - Returns the version list (each version carries number, author, timestamp, and
    message when present) as returned by the server.
- Add an optional `expand` input field, passed through on `get` and `search`, so
  callers can request `expand=history.lastUpdated,version` and similar.
- Update the tool description to document the new action and `expand` parameter.
- Add unit and integration test coverage for the new action and the expand
  passthrough in both modes.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `confluence-tool`: gains a version-history requirement (the `history` action,
  per-mode endpoints, pagination) and an expand-passthrough requirement on
  `get`/`search`.

## Impact

- `src/tools/confluence/index.js` — action enum, `buildRequest()` cases, input
  schema, tool description.
- `tests/unit/tools/confluence.test.js`, `tests/integration/tools/confluence.test.js`
  — new coverage.
- No config schema changes: `confluence.api` already selects cloud vs dc; auth is
  unchanged (server-side bearer token, never accepted in input).

## Non-goals

- No client-side filtering or aggregation of versions by user or date range — the
  action returns the server's version list; counting is the caller's job.
- No new config keys, no changes to the generic `api` tool.
- No support for the Cloud v1 history endpoint (`/rest/api/content/{id}/history`);
  the v2 versions endpoint is the Cloud path.