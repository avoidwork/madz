# Tasks

## 1. Implementation

- [x] 1.1 Create `src/agent/validateSubAgentsAsync.js` with the `validateSubAgentsAsync(config)` function that validates each entry's `graphId`, `url` (via `filterUrl()`), `mode`, and `headers` (credential detection), returning a filtered config object
- [x] 1.2 Integrate the validation call in `src/agent/deepAgents.js` — import `validateSubAgentsAsync` and call it before `createAsyncSubagentDefinitions(config)`, passing the validated config

## 2. Testing

- [x] 2.1 Create `tests/unit/validateSubAgentsAsync.test.js` with unit tests covering: valid entry passes, forbidden scheme rejected, URL outside allowlist rejected, invalid mode rejected, credential-shaped header warning, empty section no-op, entry with no URL passes, mixed valid/invalid entries, URL query string redaction in logs