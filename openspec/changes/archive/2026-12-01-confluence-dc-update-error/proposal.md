# Proposal

## Why

The Confluence tool's `update` action fails with a bare `HTTP 400` in Data Center (`dc`) mode, while `create` and `get` succeed. The failure returns no detail and leaves the page untouched, making the cause undiagnosable.

## What Changes

- Fix the `dc` update request body in `src/tools/confluence/index.js` to include `id` (as a string) and `type: "page"`, matching the `dc` create branch and the Confluence DC REST v1 `PUT /rest/api/content/{id}` contract.
- Surface the server's actual error message on failure by parsing `result.body` defensively and returning `error` of the form `HTTP <status>: <message>` when a `message` field is present.
- Include the raw `body` in the failure result alongside `status`, `error`, and `action`.
- Add regression tests in `tests/unit/tools/confluence.test.js` for the `dc` update body and the failure path (JSON `message`, non-JSON body, empty body).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `confluence-tool`: The `Configurable API mode for Cloud and Data Center` and `Input validation and error mapping` requirements are updated to reflect that the `dc` update request body includes `id` and `type: "page"`, and that non-2xx responses surface the server's error message and raw body.

## Impact

- `src/tools/confluence/index.js` — `dc` update branch and failure path.
- `tests/unit/tools/confluence.test.js` — new regression tests.
- No API or dependency changes. No breaking changes.

## Non-goals

- No change to the `cloud` update path or to `create`/`get`.
- No change to `src/tools/api/index.js` (`makeApiRequest` already keeps `body` on the result).
- No change to authentication or configuration handling.
