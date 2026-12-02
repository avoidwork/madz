## Why

The Confluence tool's `update` action fails with a bare `HTTP 400` in Data Center (`dc`) mode, and the failure result discards the server's error message, so the cause cannot be diagnosed.

## What Changes

- Include `id` (string) and `type: "page"` in the `dc` update PUT body, matching the `dc` create branch and Confluence DC REST v1.
- On a failed request, extract the server's `message` from a JSON response body and append it to `error` (`HTTP <status>: <message>`).
- Return the raw response `body` on failure alongside `status`, `error` and `action`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `confluence-tool`: the Data Center update request shape and the failure result shape change.

## Impact

- `src/tools/confluence/index.js` (`buildRequest` update/dc branch; failure path).
- `tests/unit/tools/confluence.test.js`.
- `makeApiRequest` in `src/tools/api/index.js` is unchanged.
