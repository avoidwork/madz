# Tasks

## 1. Implementation

- [x] 1.1 Add `history` to `CONFLUENCE_ACTIONS` in `src/tools/confluence/index.js`
- [x] 1.2 Add a `case "history"` in `buildRequest()`: dc mode → `GET /rest/experimental/content/{id}/version`, cloud mode → `GET /wiki/api/v2/pages/{id}/versions`, passing `limit`/`start` as query params
- [x] 1.3 Add an optional `expand` string field to `ConfluenceInputSchema` and thread it into the `get` and `search` request builders (caller's value wins over the dc `get` default `body.storage`)
- [x] 1.4 Update the tool `description` string to document the `history` action and the `expand` parameter

## 2. Tests

- [x] 2.1 Unit tests in `tests/unit/tools/confluence.test.js`: `history` URL construction and pagination params in both cloud and dc modes; `expand` passthrough on `get` (dc) and `search` (cloud); default behavior unchanged without `expand`
- [x] 2.2 Integration test in `tests/integration/tools/confluence.test.js`: version history fetch against the in-memory mock, including a 404 for an unknown page

## 3. Verification

- [x] 3.1 Run the confluence unit and integration tests
- [x] 3.2 Run `npm run lint` and `npm run coverage`